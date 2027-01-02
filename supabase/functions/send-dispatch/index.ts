// send-dispatch — editorial dispatch sender using the project email queue.
// POST { dispatch_id, subject, html_path, test_mode, test_recipient }

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

type DbClient = SupabaseClient<any, "public", any>;
import { DISPATCH_002_HTML_B64 } from "./dispatch_002.ts";
import { DISPATCH_003_HTML } from "./dispatch_003.ts";
import { DISPATCH_004_HTML } from "./dispatch_004.ts";
import { deliver, type DeliverResult, type Outcome, type Recipient } from "./deliver.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-visitor-id, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const FROM = "Dead Set <noreply@notify.dead-set.org>";
const REPLY_TO = "grateful_jaguaro@dead-set.org";
const SENDER_DOMAIN = "notify.dead-set.org";

// Decode base64 HTML payload (Latin-1 safe).
function decodeB64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}

const DISPATCH_HTML: Record<string, string> = {
  "dispatches/002.html": decodeB64(DISPATCH_002_HTML_B64),
  "002": decodeB64(DISPATCH_002_HTML_B64),
  "dispatches/003.html": DISPATCH_003_HTML,
  "003": DISPATCH_003_HTML,
  "dispatches/004.html": DISPATCH_004_HTML,
  "004": DISPATCH_004_HTML,
};

function parseJwtClaims(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;

  try {
    const payload = parts[1]
      .replaceAll("-", "+")
      .replaceAll("_", "/")
      .padEnd(Math.ceil(parts[1].length / 4) * 4, "=");
    return JSON.parse(atob(payload)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getTransactionalUnsubscribeToken(
  supabase: DbClient,
  email: string,
): Promise<{ token?: string; error?: string }> {
  const normalizedEmail = email.toLowerCase();
  const { data: existingToken, error: lookupError } = await supabase
    .from("email_unsubscribe_tokens")
    .select("token")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (lookupError) return { error: `Unsubscribe lookup failed: ${lookupError.message}` };
  if (existingToken?.token) return { token: existingToken.token as string };

  const token = generateToken();
  const { error: tokenError } = await supabase
    .from("email_unsubscribe_tokens")
    .upsert({ token, email: normalizedEmail }, { onConflict: "email", ignoreDuplicates: true });
  if (tokenError) return { error: `Unsubscribe token failed: ${tokenError.message}` };

  const { data: storedToken, error: rereadError } = await supabase
    .from("email_unsubscribe_tokens")
    .select("token")
    .eq("email", normalizedEmail)
    .maybeSingle();
  if (rereadError || !storedToken?.token) {
    return { error: "Unsubscribe token could not be confirmed" };
  }

  return { token: storedToken.token as string };
}

async function enqueueDispatchEmail(args: {
  supabase: DbClient;
  to: string;
  subject: string;
  html: string;
  label: string;
}): Promise<Outcome> {
  const messageId = crypto.randomUUID();
  const { token: unsubscribeToken, error: tokenError } =
    await getTransactionalUnsubscribeToken(args.supabase, args.to);
  if (tokenError || !unsubscribeToken) return { error: tokenError ?? "Missing unsubscribe token" };

  const { error: logError } = await args.supabase.from("email_send_log").insert({
    message_id: messageId,
    template_name: args.label,
    recipient_email: args.to,
    status: "pending",
  });
  if (logError) return { error: `Send log failed: ${logError.message}` };

  const { error: enqueueError } = await args.supabase.rpc("enqueue_email", {
    queue_name: "transactional_emails",
    payload: {
      message_id: messageId,
      to: args.to,
      from: FROM,
      reply_to: REPLY_TO,
      sender_domain: SENDER_DOMAIN,
      subject: args.subject,
      html: args.html,
      text: "Dead-Set.Org Editorial Dispatch",
      purpose: "transactional",
      label: args.label,
      idempotency_key: `${args.label}-${args.to}-${messageId}`,
      unsubscribe_token: unsubscribeToken,
      queued_at: new Date().toISOString(),
    },
  });
  if (enqueueError) {
    const error = `Queue failed: ${enqueueError.message}`;
    // No database error code means the request itself failed (a timeout, say),
    // and the email may be in the queue. Leave it logged as pending.
    if (!enqueueError.code) return { error, unsure: true };
    // Nothing was queued, so the log must not go on saying "pending": that is
    // what alreadySent() reads, and it would skip this person on a retry.
    await args.supabase
      .from("email_send_log")
      .update({ status: "failed", error_message: enqueueError.message })
      .eq("message_id", messageId);
    return { error };
  }

  return { id: messageId };
}

/** Everyone this dispatch has been queued for or sent to, from the send log. */
async function alreadySent(supabase: DbClient, label: string): Promise<Set<string>> {
  const PAGE = 1000;
  const had = new Set<string>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("email_send_log")
      .select("recipient_email")
      .eq("template_name", label)
      .in("status", ["pending", "sent"])
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not read the send log: ${error.message}`);
    for (const row of data ?? []) had.add(String(row.recipient_email).trim().toLowerCase());
    if ((data ?? []).length < PAGE) return had;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: corsHeaders,
    });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Authorization: must be either the service-role key, or an authenticated
  // admin user. verify_jwt=true ensures an Authorization header is present.
  const authHeader = req.headers.get("Authorization") ?? "";
  const presentedToken = authHeader.replace(/^Bearer\s+/i, "");
  const isServiceRole =
    presentedToken === SERVICE_KEY || parseJwtClaims(presentedToken)?.role === "service_role";

  if (!isServiceRole) {
    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: userRes } = await userClient.auth.getUser();
    const uid = userRes?.user?.id;
    if (!uid) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const adminClient = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false },
    });
    const { data: roleRow } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", uid)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const dispatchId = String(body.dispatch_id ?? "").trim();
  const subject = String(body.subject ?? "").trim();
  const htmlPath = String(body.html_path ?? "").trim();
  const testMode = body.test_mode === true;
  const testRecipient = body.test_recipient
    ? String(body.test_recipient).trim()
    : null;

  if (!dispatchId || !subject || !htmlPath) {
    return new Response(
      JSON.stringify({
        error: "Missing required fields: dispatch_id, subject, html_path",
      }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  const baseHtml = DISPATCH_HTML[htmlPath] ?? DISPATCH_HTML[dispatchId];
  if (!baseHtml) {
    return new Response(
      JSON.stringify({ error: `Unknown dispatch html_path: ${htmlPath}` }),
      {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false },
  });

  // Build recipient list.
  let recipients: Recipient[] = [];

  if (testMode) {
    if (!testRecipient) {
      return new Response(
        JSON.stringify({ error: "test_mode=true requires test_recipient" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }
    // Try to enrich with profile so the test renders identically to a real send.
    const { data: enriched } = await supabase
      .from("dispatch_recipients")
      .select("user_id,email,display_name,dispatch_unsubscribe_token")
      .eq("email", testRecipient)
      .maybeSingle();

    recipients = [
      {
        user_id: enriched?.user_id ?? "00000000-0000-0000-0000-000000000000",
        email: testRecipient,
        display_name: enriched?.display_name ?? null,
        dispatch_unsubscribe_token:
          enriched?.dispatch_unsubscribe_token ?? "test-token",
      },
    ];
  } else {
    const { data, error } = await supabase
      .from("dispatch_recipients")
      .select("user_id,email,display_name,dispatch_unsubscribe_token");
    if (error) {
      return new Response(
        JSON.stringify({ error: `Recipient query failed: ${error.message}` }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }
    recipients = (data ?? []) as Recipient[];
  }

  // A test is logged under its own name, so that testing a dispatch on yourself
  // does not count as having received the real one.
  const loggedId = testMode ? `${dispatchId}-test` : dispatchId;
  const label = `dispatch-${loggedId}`;

  let results: DeliverResult[];
  try {
    results = await deliver({
      html: baseHtml,
      dispatchId,
      recipients,
      testMode,
      deps: {
        alreadySent: () => alreadySent(supabase, label),
        claim: async (key, email) => {
          const { data, error } = await supabase.rpc("claim_email_idempotency", {
            _key: key,
            _template_name: label,
            _recipient_email: email,
          });
          if (error) throw new Error(`Claim failed: ${error.message}`);
          return data === true;
        },
        release: async (key) => {
          const { error } = await supabase
            .from("email_idempotency")
            .delete()
            .eq("idempotency_key", key);
          if (error) console.error("Could not release a dispatch claim", { key, error });
        },
        enqueue: (r, html) =>
          enqueueDispatchEmail({ supabase, to: r.email, subject, html, label }),
        record: async (r, { id, error }) => {
          const { error: recordError } = await supabase.from("dispatch_sends").insert({
            dispatch_id: loggedId,
            user_id: r.user_id,
            email: r.email,
            resend_message_id: id ?? null,
            status: error ? "failed" : "queued",
            error_message: error ?? null,
          });
          if (recordError) console.error("Could not record a dispatch send", recordError);
        },
        // Keep enqueue bursts gentle so the dispatcher can drain smoothly.
        pause: () => new Promise((done) => setTimeout(done, 200)),
      },
    });
  } catch (e) {
    // deliver() throws only before the first email is queued.
    const reason = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: `Nothing was sent. ${reason}` }), {
      status: 422,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const count = (status: DeliverResult["status"]) =>
    results.filter((r) => r.status === status).length;

  return new Response(
    JSON.stringify({
      ok: true,
      dispatch_id: dispatchId,
      test_mode: testMode,
      recipient_count: recipients.length,
      sent_count: count("sent"),
      failed_count: count("failed"),
      skipped_count: count("skipped"),
      results,
    }),
    {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    },
  );
});
