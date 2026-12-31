-- Every signed-in UPDATE on public.setlists failed with
--   42P17 infinite recursion detected in policy for relation "setlists"
-- so members could not rename a setlist or change its visibility.
--
-- "Collaborators can update setlists" read public.setlists inside its own
-- WITH CHECK. That was harmless until 20260930120000_ugc_safety_pass.sql gave
-- setlists a SELECT policy with a subquery of its own (blocked_users), which
-- is what makes Postgres refuse the nested read.
--
-- The creator lookup moves into a SECURITY DEFINER helper, which does not
-- re-enter the policies. STABLE matters: it reads the row as it was before the
-- UPDATE, so the check compares the new creator_id with the old one.
--
-- UPDATE checks are OR-ed across permissive policies, so the owner policy
-- needs the same check. Without it a collaborator could set creator_id to
-- themselves and pass on the owner policy alone.
--
-- Applied to production by hand on 2026-12-31. Safe to run again.

create or replace function public.setlist_creator_is(_setlist_id uuid, _creator_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as 'select exists (select 1 from public.setlists where id = _setlist_id and creator_id = _creator_id)';

revoke all on function public.setlist_creator_is(uuid, uuid) from public, anon;
grant execute on function public.setlist_creator_is(uuid, uuid) to authenticated;

alter policy "Collaborators can update setlists" on public.setlists
  with check (
    public.is_setlist_collaborator(auth.uid(), id)
    and public.setlist_creator_is(id, creator_id)
  );

alter policy "Users can update own setlists" on public.setlists
  with check (
    creator_id = auth.uid()
    and public.setlist_creator_is(id, creator_id)
  );
