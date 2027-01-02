import { describe, expect, it, vi } from "vitest";
import { readSource } from "@/test/sourceFiles";
import { dispatchUnsubscribeUrl, personalize } from "../../../supabase/functions/send-dispatch/personalize";
import { deliver, type DeliverDeps, type Recipient } from "../../../supabase/functions/send-dispatch/deliver";
import { DISPATCH_002_HTML_B64 } from "../../../supabase/functions/send-dispatch/dispatch_002";
import { DISPATCH_003_HTML } from "../../../supabase/functions/send-dispatch/dispatch_003";
import { DISPATCH_004_HTML } from "../../../supabase/functions/send-dispatch/dispatch_004";

const TOKEN = "3f0c1c52-5f4e-4c0e-9a55-0d6f6b0f7a11";
const LINK = `href="${dispatchUnsubscribeUrl(TOKEN)}"`;
const render = (html: string, displayName: string | null = null) =>
  personalize({ html, dispatchId: "005", displayName, unsubscribeToken: TOKEN });
const PAGE = `<p>Hey Now —</p><a href="{{unsubscribe_url}}">Unsubscribe</a>`;

describe("every dispatch carries a working unsubscribe link", () => {
  const templates = {
    "002": new TextDecoder().decode(Uint8Array.from(atob(DISPATCH_002_HTML_B64), (c) => c.charCodeAt(0))),
    "003": DISPATCH_003_HTML,
    "004": DISPATCH_004_HTML,
  };
  it.each(Object.entries(templates))("dispatch %s", (_id, html) => {
    const doc = new DOMParser().parseFromString(render(html), "text/html");
    const links = [...doc.querySelectorAll("a")].filter((a) => /unsubscribe/i.test(a.textContent ?? ""));
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      `https://dead-set.org/unsubscribe?token=${TOKEN}&kind=dispatch`,
    ]);
    expect(doc.documentElement.outerHTML).not.toContain("{{");
  });

  it("refuses a template with no link, a misspelled one, or a reader with no token", () => {
    expect(() => render("<p>Hey Now —</p>")).toThrow(/no unsubscribe link/);
    expect(() => render(`${PAGE}{{unsubscribe_link}}`)).toThrow(/\{\{unsubscribe_link\}\}/);
    expect(() => personalize({ html: PAGE, dispatchId: "005", displayName: null, unsubscribeToken: "" })).toThrow(/token/);
  });

  it("treats a display name as text, never as markup or a pattern", () => {
    const out = render(`${PAGE}{{display_name}}`, `$& <b>"{{x}}`);
    expect(out).toContain(`Hey $&amp; &lt;b&gt;&quot;{{x}} —`);
    expect(out).toContain(LINK);
  });

  it("tags ordinary links and leaves the unsubscribe link alone", () => {
    const out = render(`${PAGE}<a href="https://dead-set.org/songbook">x</a>`);
    expect(out).toContain("/songbook?utm_source=dispatch&utm_medium=email&utm_campaign=dispatch_005");
    expect(out).toContain(LINK);
  });
});

const person = (email: string, token = TOKEN): Recipient => ({
  user_id: email, email, display_name: null, dispatch_unsubscribe_token: token,
});
const LIST = [person("a@x.com"), person("B@x.com")];

/** One database shared by every send, with an atomic claim like Postgres. */
function world(over: Partial<DeliverDeps> = {}, history: string[] = []) {
  const claims = new Set<string>();
  const inbox: string[] = [];
  const deps: DeliverDeps = {
    alreadySent: async () => new Set(history),
    claim: async (key) => !claims.has(key) && !!claims.add(key),
    release: async (key) => void claims.delete(key),
    enqueue: async (r) => (inbox.push(r.email), { id: r.email }),
    record: async () => {},
    ...over,
  };
  const send = (recipients = LIST, testMode = false, html = PAGE) =>
    deliver({ html, dispatchId: "005", recipients, testMode, deps });
  return { claims, inbox, send };
}
const statuses = (rs: { status: string }[]) => rs.map((r) => r.status);

describe("nobody gets the same dispatch twice", () => {
  it("a second press sends nothing, and two presses at once send one each", async () => {
    const w = world();
    await Promise.all([w.send(), w.send()]);
    expect([...w.inbox].sort()).toEqual(["B@x.com", "a@x.com"]);
    expect(statuses(await w.send())).toEqual(["skipped", "skipped"]);
    expect(w.inbox).toHaveLength(2);
  });

  it("the same address in another case is the same person", async () => {
    const w = world();
    await w.send([person("a@x.com"), person("A@X.com ")]);
    expect(w.inbox).toHaveLength(1);
  });

  it("skips people who had it before claims existed", async () => {
    const w = world({}, ["b@x.com"]);
    expect(statuses(await w.send())).toEqual(["sent", "skipped"]);
  });

  it("someone new still gets it on a later press", async () => {
    const w = world();
    await w.send();
    await w.send([...LIST, person("c@x.com")]);
    expect(w.inbox).toEqual(["a@x.com", "B@x.com", "c@x.com"]);
  });

  it("sends nothing if the send log cannot be read", async () => {
    const w = world({ alreadySent: () => Promise.reject(new Error("down")) });
    await expect(w.send()).rejects.toThrow("down");
    expect(w.inbox).toEqual([]);
  });

  it("does not email someone whose claim could not be made", async () => {
    const record = vi.fn(async () => {});
    const w = world({ claim: () => Promise.reject(new Error("down")), record });
    expect(statuses(await w.send())).toEqual(["failed", "failed"]);
    expect(w.inbox).toEqual([]);
    expect(record).toHaveBeenCalledTimes(2);
  });

  it("retries a definite queue failure, but not one that may have gone out", async () => {
    const sure = world({ enqueue: async () => ({ error: "refused" }) });
    await sure.send();
    expect(sure.claims.size).toBe(0);
    for (const enqueue of [
      async () => ({ error: "timeout", unsure: true }),
      () => Promise.reject(new Error("timeout")),
    ]) {
      const w = world({ enqueue });
      expect(statuses(await w.send())).toEqual(["failed", "failed"]);
      expect(statuses(await w.send())).toEqual(["skipped", "skipped"]);
    }
  });

  it("one reader with no link stops the send before anyone is emailed", async () => {
    const w = world();
    await expect(w.send([...LIST, person("c@x.com", "")])).rejects.toThrow(/token/);
    expect(w.inbox).toEqual([]);
    expect(w.claims.size).toBe(0);
  });

  it("a test can be repeated and does not use up the real send", async () => {
    const w = world({}, ["a@x.com"]);
    await w.send([LIST[0]], true);
    await w.send([LIST[0]], true);
    expect(w.inbox).toHaveLength(2);
    expect(w.claims.size).toBe(0);
  });
});

describe("send-dispatch wiring", () => {
  const src = readSource("supabase/functions/send-dispatch/index.ts");
  it("uses the enforced claim and logs tests under their own name", () => {
    expect(src).toMatch(/await deliver\(\{/);
    expect(src).toMatch(/rpc\("claim_email_idempotency"/);
    expect(src).toMatch(/return data === true;/);
    expect(src).toMatch(/testMode \? `\$\{dispatchId\}-test` : dispatchId/);
    expect(src.match(/rpc\("enqueue_email"/g)).toHaveLength(1);
  });
});
