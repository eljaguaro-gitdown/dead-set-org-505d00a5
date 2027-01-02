// Turns a dispatch template into one reader's email. Pure, so the tests run it.

export const SITE_ORIGIN = "https://dead-set.org";

export function dispatchUnsubscribeUrl(token: string): string {
  return `${SITE_ORIGIN}/unsubscribe?token=${encodeURIComponent(token)}&kind=dispatch`;
}

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Throws unless the finished email carries this reader's own unsubscribe link.
 *
 * Dispatch 004's template spelled the link `{{unsubscribe_url}}`, which the
 * sender did not know, and nothing said so. An email nobody can opt out of must
 * not go out, so a template with no link, or with any placeholder left
 * unfilled, is an error here instead of a dead link in an inbox.
 */
export function personalize(opts: {
  html: string;
  dispatchId: string;
  displayName: string | null;
  unsubscribeToken: string;
}): string {
  const { html, dispatchId, unsubscribeToken } = opts;
  if (!unsubscribeToken) throw new Error("This reader has no unsubscribe token");

  const unsubUrl = dispatchUnsubscribeUrl(unsubscribeToken);

  // 1. Links first, while the text is still only the template's own, so a
  //    display name can never be read as markup or as a placeholder.
  let out = html
    .replace(/\{\{unsubscribe_url\}\}/g, () => unsubUrl)
    .replace(/\{\{unsubscribe_token\}\}/g, () => encodeURIComponent(unsubscribeToken))
    .replace(/href="#"/g, () => `href="${unsubUrl}"`);

  const leftover = out.replace(/\{\{display_name\}\}/g, "").match(/\{\{[^}]*\}\}/);
  if (leftover) throw new Error(`Unfilled placeholder in the template: ${leftover[0]}`);
  if (!out.includes(`href="${unsubUrl}"`)) {
    throw new Error("The template has no unsubscribe link");
  }

  // 2. UTM params on every http(s) link except unsubscribe.
  const utm = `utm_source=dispatch&utm_medium=email&utm_campaign=dispatch_${dispatchId}`;
  out = out.replace(/href="(https?:\/\/[^"]+)"/g, (_m, url: string) => {
    if (url.includes("/unsubscribe")) return `href="${url}"`;
    return `href="${url}${url.includes("?") ? "&" : "?"}${utm}"`;
  });

  // 3. Salutation. Older templates hard-code "Hey Now —"; newer ones may use
  //    {{display_name}}.
  const name = opts.displayName?.trim() ? escapeHtml(opts.displayName.trim()) : null;
  if (name) out = out.replace(/Hey Now —/g, () => `Hey ${name} —`);
  return out.replace(/\{\{display_name\}\}/g, () => name ?? "Now");
}
