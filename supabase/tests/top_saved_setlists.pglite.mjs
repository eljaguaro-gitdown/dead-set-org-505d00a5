// Real-Postgres test for supabase/migrations/20270102120000_top_saved_setlists.sql.
// Not part of vitest (see playback_issues.pglite.mjs for installing PGlite).
//
//   node supabase/tests/top_saved_setlists.pglite.mjs <pglite-dir> \
//     supabase/migrations/20270102120000_top_saved_setlists.sql
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
import path from "path";
import assert from "assert/strict";

const [pgliteDir, migration] = process.argv.slice(2);
if (!pgliteDir || !migration) {
  console.error("usage: node top_saved_setlists.pglite.mjs <pglite-dir> <migration.sql>");
  process.exit(2);
}
const { PGlite } = await import(pathToFileURL(path.join(pgliteDir, "node_modules/@electric-sql/pglite/dist/index.js")).href);
const db = new PGlite();
let passed = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); passed++; };

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const [MAKER, A, B, C] = [1, 2, 3, 4].map(id);
const [TWO, ONE_PLAYED, ONE_QUIET, PRIVATE, SELF_ONLY, UNSAVED] = [11, 12, 13, 14, 15, 16].map(id);

// Default privileges as production has them, BEFORE the migration: without
// them a revoke that does nothing still looks like it worked.
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table public.setlists (id uuid primary key, creator_id uuid not null, is_public boolean, play_count int, created_at timestamptz default now());
create table public.favorites (user_id uuid not null, setlist_id uuid not null references public.setlists(id), created_at timestamptz default now(), unique (user_id, setlist_id));
alter table public.favorites enable row level security;
grant select on public.favorites to authenticated;
create policy own on public.favorites for select to authenticated using (user_id = nullif(current_setting('request.jwt.claim.sub', true), '')::uuid);
insert into public.setlists (id, creator_id, is_public, play_count) values
  ('${TWO}', '${MAKER}', true, 0), ('${ONE_PLAYED}', '${MAKER}', true, 9), ('${ONE_QUIET}', '${MAKER}', true, 1),
  ('${PRIVATE}', '${MAKER}', false, 50), ('${SELF_ONLY}', '${MAKER}', true, 50), ('${UNSAVED}', '${MAKER}', true, 99);
insert into public.favorites (user_id, setlist_id) values
  ('${A}', '${TWO}'), ('${B}', '${TWO}'), ('${MAKER}', '${TWO}'),
  ('${A}', '${ONE_PLAYED}'), ('${B}', '${ONE_QUIET}'),
  ('${A}', '${PRIVATE}'), ('${B}', '${PRIVATE}'), ('${C}', '${PRIVATE}'),
  ('${MAKER}', '${SELF_ONLY}');
`);

const sql = readFileSync(migration, "utf8");
await db.exec(sql);
await db.exec(sql); // a replay changes nothing

const ranking = async (arg = "") =>
  (await db.query(`select setlist_id, save_count::int as n from public.top_saved_setlists(${arg})`)).rows.map((r) => [r.setlist_id, r.n]);
const EXPECTED = [[TWO, 2], [ONE_PLAYED, 1], [ONE_QUIET, 1]];

eq(await ranking(), EXPECTED, "others' saves, ties by plays; private, self-saved and unsaved are absent");
eq(await ranking("1"), EXPECTED.slice(0, 1), "the limit holds");
for (const silly of ["0", "-5"]) eq((await ranking(silly)).length, 1, `limit ${silly} is clamped`);
eq((await ranking("null")).length, 3, "a null limit falls back to the default");
eq((await ranking("100000")).length, 3, "a huge limit is accepted and capped");

// Signed out: the totals, and nothing else.
await db.exec("set role anon");
eq(await ranking(), EXPECTED, "a signed-out visitor can read the ranking");
await assert.rejects(db.query("select * from public.favorites"), /permission denied/); passed++;
await db.exec("reset role");

// Signed in: still only your own rows in the table.
await db.exec(`set request.jwt.claim.sub = '${C}'; set role authenticated`);
eq(await ranking(), EXPECTED, "a signed-in visitor reads the same ranking");
eq((await db.query("select * from public.favorites")).rows.map((r) => r.setlist_id), [PRIVATE], "only their own save is visible");
await db.exec("reset role");

const cols = (await db.query("select * from public.top_saved_setlists()")).fields.map((f) => f.name);
eq(cols, ["setlist_id", "save_count"], "no column names a person");

const acl = (await db.query("select proacl::text as acl from pg_proc where proname = 'top_saved_setlists'")).rows[0].acl;
eq(/[{,]=X/.test(acl), false, "no grant to PUBLIC");

console.log(`top_saved_setlists: ${passed} checks passed`);
