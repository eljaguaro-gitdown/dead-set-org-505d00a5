// Real-Postgres test for 20261231201500_setlists_update_policy_recursion.sql.
// Not part of vitest: it needs PGlite (see playback_issues.pglite.mjs).
//
//   node supabase/tests/setlists_update_policy.pglite.mjs /tmp/pglite \
//     supabase/migrations/20261231201500_setlists_update_policy_recursion.sql
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
import path from "path";
import assert from "assert/strict";

const [pgliteDir, migrationPath] = process.argv.slice(2);
const { PGlite } = await import(pathToFileURL(path.join(pgliteDir, "node_modules/@electric-sql/pglite/dist/index.js")).href);
const db = new PGlite();
const OWNER = "11111111-1111-4111-8111-111111111111";
const COLLAB = "22222222-2222-4222-8222-222222222222";
const STRANGER = "33333333-3333-4333-8333-333333333333";
const SID = "44444444-4444-4444-8444-444444444444";

// Production's policies as they stood before the fix.
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table public.setlists (id uuid primary key, creator_id uuid not null, title text, is_public boolean default true);
create table public.collaborators (setlist_id uuid, user_id uuid);
create table public.blocked_users (blocker_id uuid, blocked_id uuid);
create function public.is_setlist_collaborator(_user_id uuid, _setlist_id uuid) returns boolean
  language sql stable security definer set search_path to 'public'
  as $$ select exists (select 1 from public.collaborators where setlist_id = _setlist_id and user_id = _user_id) $$;
alter table public.setlists enable row level security;
create policy "Viewable setlists" on public.setlists for select
  using (is_public = true or creator_id = auth.uid() or public.is_setlist_collaborator(auth.uid(), id));
create policy "Blocked creators' setlists are hidden from blockers" on public.setlists as restrictive for select to authenticated
  using (not exists (select 1 from public.blocked_users b where b.blocker_id = (select auth.uid()) and b.blocked_id = setlists.creator_id));
create policy "Users can update own setlists" on public.setlists for update to authenticated using (creator_id = auth.uid());
create policy "Collaborators can update setlists" on public.setlists for update to authenticated
  using (public.is_setlist_collaborator(auth.uid(), id))
  with check (public.is_setlist_collaborator(auth.uid(), id)
    and creator_id = (select s.creator_id from public.setlists s where s.id = setlists.id));
insert into public.setlists values ('${SID}', '${OWNER}', 'Phil Love', false);
insert into public.collaborators values ('${SID}', '${COLLAB}');
`);

const update = async (uid, set) => {
  await db.exec(`select set_config('test.uid', '${uid}', false); set role authenticated;`);
  try {
    return (await db.query(`update public.setlists set ${set} where id = '${SID}'`)).affectedRows;
  } catch (e) {
    return e.message;
  } finally {
    await db.exec("reset role");
  }
};

assert.match(String(await update(OWNER, "is_public = true")), /infinite recursion/, "the bug reproduces before the fix");

const migration = readFileSync(migrationPath, "utf8");
await db.exec(migration);
await db.exec(migration); // safe to run again

assert.equal(await update(OWNER, "is_public = true"), 1, "owner changes visibility");
assert.equal(await update(OWNER, "title = 'Renamed'"), 1, "owner renames");
assert.equal(await update(COLLAB, "title = 'Together'"), 1, "collaborator edits");
assert.match(String(await update(COLLAB, `creator_id = '${COLLAB}'`)), /row-level security/, "collaborator cannot take ownership");
assert.equal(await update(STRANGER, "title = 'Nope'"), 0, "stranger changes nothing");
const { rows } = await db.query("select has_function_privilege('anon', 'public.setlist_creator_is(uuid,uuid)', 'execute') a");
assert.equal(rows[0].a, false, "anon cannot call the helper");
console.log("setlists update policy: all checks passed");
