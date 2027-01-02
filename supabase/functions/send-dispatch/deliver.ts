// Who gets a dispatch, and never twice. Pure, so the tests run it; index.ts
// supplies the database.
import { personalize } from "./personalize.ts";

export interface Recipient {
  user_id: string;
  email: string;
  display_name: string | null;
  dispatch_unsubscribe_token: string;
}

export interface Outcome {
  id?: string;
  error?: string;
  unsure?: boolean;
}

export interface DeliverDeps {
  /** Lower-cased addresses this dispatch has already gone to. Throws if unknown. */
  alreadySent: () => Promise<Set<string>>;
  /** Atomic: true for exactly one caller per key. Throws if it could not ask. */
  claim: (key: string, email: string) => Promise<boolean>;
  release: (key: string) => Promise<void>;
  /** `unsure` means it may have been queued anyway, so the claim is kept. */
  enqueue: (r: Recipient, html: string) => Promise<Outcome>;
  record: (r: Recipient, outcome: Outcome) => Promise<void>;
  pause?: () => Promise<void>;
}

export interface DeliverResult {
  email: string;
  status: "sent" | "failed" | "skipped";
  id?: string;
}

export const dispatchKey = (dispatchId: string, email: string): string =>
  `dispatch-${dispatchId}-${email.trim().toLowerCase()}`;

/**
 * Every email is rendered before the first one is queued, so a template fault
 * stops the whole send instead of reaching half the list.
 *
 * A live send then claims each address before queueing it. Unlike the welcome
 * email this FAILS CLOSED: if the claim cannot be made, that person is not
 * emailed. A missed dispatch can be sent again, and a second copy cannot be
 * taken back. Pressing Send twice, or again after a timeout, reaches only the
 * people who have not had it yet.
 */
export async function deliver(opts: {
  html: string;
  dispatchId: string;
  recipients: Recipient[];
  testMode: boolean;
  deps: DeliverDeps;
}): Promise<DeliverResult[]> {
  const { html, dispatchId, recipients, testMode, deps } = opts;

  const emails = recipients.map((r) => ({
    r,
    html: personalize({
      html,
      dispatchId,
      displayName: r.display_name,
      unsubscribeToken: r.dispatch_unsubscribe_token,
    }),
  }));

  // Dispatches sent before claims existed are only in the send log.
  const had = testMode ? new Set<string>() : await deps.alreadySent();
  const results: DeliverResult[] = [];

  for (const { r, html: body } of emails) {
    const key = dispatchKey(dispatchId, r.email);

    if (!testMode) {
      if (had.has(r.email.trim().toLowerCase())) {
        results.push({ email: r.email, status: "skipped" });
        continue;
      }
      let claimed: boolean;
      try {
        claimed = await deps.claim(key, r.email);
      } catch (e) {
        await deps.record(r, { error: e instanceof Error ? e.message : String(e) });
        results.push({ email: r.email, status: "failed" });
        continue;
      }
      if (!claimed) {
        results.push({ email: r.email, status: "skipped" });
        continue;
      }
    }

    let outcome: Outcome;
    try {
      outcome = await deps.enqueue(r, body);
    } catch (e) {
      outcome = { error: e instanceof Error ? e.message : String(e), unsure: true };
    }
    if (outcome.error && !outcome.unsure && !testMode) await deps.release(key);
    await deps.record(r, outcome);
    results.push(
      outcome.error
        ? { email: r.email, status: "failed" }
        : { email: r.email, status: "sent", id: outcome.id },
    );
    if (emails.length > 1) await deps.pause?.();
  }
  return results;
}
