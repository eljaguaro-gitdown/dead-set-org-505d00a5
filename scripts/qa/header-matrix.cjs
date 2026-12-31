// Header width matrix: is the phone header inside the screen, and can the
// hamburger (the only route to Delete Account) be tapped?
//
// Runs a served build at 320-430px in five states (guest, guest with the My
// Setlists home base, member, member with it, admin with it and unread mail)
// on four pages, with the Supabase backend mocked and the real brand fonts.
//
//   npx vite build --outDir /tmp/hdr && npx vite preview --outDir /tmp/hdr --port 4181 &
//   node scripts/qa/header-matrix.cjs http://127.0.0.1:4181 after [--shots] [--strict]
//
// Exit 1 on a BLOCK: the page or header scrolls sideways, the hamburger is off
// the screen, something covers it, or a dialog is over the page (a harness
// fault: the mocked account tripped a modal). A control sitting over the
// wordmark's glyphs is listed as OVERLAP and fails the run only with --strict.
// Set PW_CHROMIUM to a Chromium binary when the repo's Playwright has no
// browser of its own installed (a sandbox with one at /opt/pw-browsers/chromium).
// To compare two builds, run it against each: it writes <label>.json beside
// the screenshots in the current directory.
const { chromium } = require("playwright");

const BASE = process.argv[2];
const LABEL = process.argv[3] || "build";
const SHOTS = process.argv.includes("--shots");
const STRICT = process.argv.includes("--strict");
const OUT = process.cwd();
const WIDTHS = [320, 340, 359, 360, 375, 390, 414, 430];
const STATES = ["guest", "guest+pill", "member", "member+pill", "admin+pill+unread"];
const PAGES = ["/about", "/", "/songbook", "/browse"];
const REF = "dplrumaqrdnzwzqmatqr";
const UID = "00000000-0000-4000-8000-000000000001";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.sig`;
const user = {
  id: UID, aud: "authenticated", role: "authenticated", email: "fan@example.test",
  app_metadata: { provider: "email" }, user_metadata: { display_name: "Test Fan" },
  created_at: "2026-01-01T00:00:00Z",
};
const session = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user };

(async () => {
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const rows = [];
  let fontsOk = null;
  for (const state of STATES) {
    const member = state.startsWith("member") || state.startsWith("admin");
    const admin = state.startsWith("admin");
    const pill = state.includes("pill");
    const unread = state.includes("unread");
    for (const width of WIDTHS) {
      const ctx = await browser.newContext({
        viewport: { width, height: 720 },
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      });
      await ctx.addInitScript(({ member, pill, session, REF }) => {
        localStorage.setItem("dead_set_visited", "1");
        if (member) {
          localStorage.setItem(`sb-${REF}-auth-token`, JSON.stringify(session));
          localStorage.setItem("dead_set_active_session", "1");
        }
        if (pill) sessionStorage.setItem("dead_set_home_base", "/my-setlists");
      }, { member, pill, session, REF });
      await ctx.route(/supabase\.co/, (route) => {
        const url = route.request().url();
        const json = (body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", "content-range": "0-0/0" } });
        if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
        if (url.includes("/auth/v1/user")) return json(user);
        if (url.includes("/auth/v1/token")) return json(session);
        const wantsObject = (route.request().headers()["accept"] || "").includes("vnd.pgrst.object");
        if (url.includes("/rest/v1/profiles")) {
          const row = { id: UID, user_id: UID, display_name: "Test Fan", avatar_url: null, home_state: null, created_at: "2026-01-01T00:00:00Z" };
          return json(wantsObject ? row : [row]);
        }
        if (url.includes("/rest/v1/user_roles")) {
          // .maybeSingle() asks for an object
          return admin ? json({ role: "admin" }) : route.fulfill({ status: 406, contentType: "application/json", body: JSON.stringify({ code: "PGRST116", message: "0 rows" }), headers: { "access-control-allow-origin": "*" } });
        }
        if (unread && url.includes("/rest/v1/rpc/")) return json(120);
        if (url.includes("/rest/v1/rpc/")) return json(null);
        return json([]);
      });
      await ctx.route(/posthog\.com|archive\.org/, (r) => r.abort());
      const page = await ctx.newPage();
      for (const path of PAGES) {
        await page.goto(BASE + path, { waitUntil: "load" });
        await page.waitForSelector("header");
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(900);
        const m = await page.evaluate(() => {
          const header = document.querySelector("header");
          const vw = document.documentElement.clientWidth;
          const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: Math.round(b.left * 10) / 10, r: Math.round(b.right * 10) / 10, w: Math.round(b.width * 10) / 10, t: b.top, b: b.bottom }; };
          const home = header.querySelector(":scope > button");
          const word = home.querySelector("span");
          const mark = home.querySelector("img");
          const mobileRow = [...header.children].find((c) => c.className.includes("sm:hidden"));
          const kids = mobileRow ? [...mobileRow.children] : [];
          const burger = header.querySelector('button[aria-label="Open menu"]');
          const wordVisible = !!word && getComputedStyle(word).display !== "none" && word.getBoundingClientRect().width > 0;
          // the span is a flex item, so its box is wider than its glyphs: measure the text itself
          const range = document.createRange();
          if (word && word.firstChild) range.selectNodeContents(word);
          const lineRects = word && word.firstChild ? [...range.getClientRects()].filter((b) => b.width > 0) : [];
          const wordRight = lineRects.length ? Math.max(...lineRects.map((b) => b.right)) : 0;
          const dialogs = document.querySelectorAll('[role=dialog],[role=alertdialog]').length;
          const first = kids.find((k) => getComputedStyle(k).display !== "none");
          const leftEdge = wordVisible ? wordRight : r(mark).r;
          const bb = burger.getBoundingClientRect();
          const hit = document.elementFromPoint(Math.min(bb.left + bb.width / 2, vw - 1), bb.top + bb.height / 2);
          return {
            vw,
            docOver: document.documentElement.scrollWidth - vw,
            headerOver: Math.round((header.scrollWidth - header.clientWidth) * 10) / 10,
            burger: r(burger),
            burgerOnScreen: bb.left >= 0 && bb.right <= vw + 0.5,
            burgerHit: !!hit && (hit === burger || burger.contains(hit)),
            wordVisible,
            wordW: word ? r(word).w : 0,
            wordLines: wordVisible ? new Set(lineRects.map((b) => Math.round(b.top))).size : 0,
            dialogs,
            pad: parseFloat(getComputedStyle(header).paddingLeft),
            pillShown: !!first && first.getAttribute("aria-label") === "Back to My Setlists" && getComputedStyle(first).display !== "none",
            gap: first ? Math.round((r(first).l - leftEdge) * 10) / 10 : null,
            kids: kids.map((k) => Math.round(k.getBoundingClientRect().width)),
            homeName: home.getAttribute("aria-label") || home.innerText.trim() || (mark && mark.alt) || "",
            fonts: ["Sancreek", "DM Sans", "IBM Plex Mono"].map((f) => document.fonts.check(`16px "${f}"`)),
          };
        });
        if (fontsOk === null) fontsOk = m.fonts;
        rows.push({ state, width, path, ...m });
        if (SHOTS && path === "/about" && (width === 320 || width === 359 || width === 360 || width === 375)) {
          await page.screenshot({ path: `${OUT}/${LABEL}-${state.replace(/\+/g, "_")}-${width}.png`, clip: { x: 0, y: 0, width, height: 90 } });
        }
      }
      await ctx.close();
    }
  }
  await browser.close();

  const block = (r) => r.docOver > 0 || r.headerOver > 0 || !r.burgerOnScreen || !r.burgerHit || r.dialogs > 0;
  const overlap = (r) => r.gap !== null && r.gap < 0;
  const blocks = rows.filter(block);
  const overlaps = rows.filter((r) => !block(r) && overlap(r));
  const bad = rows.filter((r) => block(r) || overlap(r));
  console.log(`[${LABEL}] fonts loaded (Sancreek, DM Sans, IBM Plex Mono): ${fontsOk}`);
  console.log(`[${LABEL}] combinations: ${rows.length}, BLOCK: ${blocks.length}, OVERLAP only: ${overlaps.length}`);
  console.log("state               width  page       docOver hdrOver burgerR onScr hit  word   gap   pill  kids");
  const seen = new Set();
  for (const r of rows) {
    // print /about for every cell, other pages only when they differ or fail
    const key = `${r.state}|${r.width}`;
    const isBad = bad.includes(r);
    if (r.path !== "/about" && !isBad) continue;
    if (r.path !== "/about" && seen.has(key + "bad")) continue;
    if (isBad) seen.add(key + "bad");
    console.log(
      `${r.state.padEnd(19)} ${String(r.width).padEnd(6)} ${r.path.padEnd(10)} ${String(r.docOver).padEnd(7)} ${String(r.headerOver).padEnd(7)} ${String(r.burger.r).padEnd(7)} ${String(r.burgerOnScreen).padEnd(5)} ${String(r.burgerHit).padEnd(5)}${(r.wordVisible ? r.wordLines + "line" : "no").padEnd(6)} ${String(r.gap).padEnd(5)} ${String(r.pillShown).padEnd(5)} ${r.kids.join("+")}${block(r) ? "   <-- BLOCK" : overlap(r) ? "   <-- OVERLAP" : ""}`
    );
  }
  const names = [...new Set(rows.map((r) => r.homeName))];
  console.log(`[${LABEL}] home button accessible names seen: ${JSON.stringify(names)}`);
  require("fs").writeFileSync(`${OUT}/${LABEL}.json`, JSON.stringify(rows));
  process.exit(blocks.length || (STRICT && overlaps.length) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
