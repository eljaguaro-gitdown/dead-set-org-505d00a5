-- "Top Community Setlists" ranks by saves instead of upvotes.
--
-- `favorites` is readable only by its owner, and it stays that way. This
-- function answers one question about it: how many OTHER people saved each
-- public setlist. It returns totals only, never who saved what.
--
-- Two exclusions:
--   * a private setlist never appears, even if somebody saved it while it
--     was public;
--   * a maker's save of their own setlist does not count toward its rank.
--
-- Upvotes are retired from the screens but nothing is deleted here: the
-- table, the column and the existing votes stay where they are.
--
-- Safe to apply twice: it only replaces one function and its grants.
create or replace function public.top_saved_setlists(p_limit integer default 8)
returns table (setlist_id uuid, save_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, count(*)
    from public.favorites f
    join public.setlists s on s.id = f.setlist_id
   where s.is_public
     and f.user_id <> s.creator_id
   group by s.id
   order by count(*) desc, s.play_count desc nulls last, s.created_at desc, s.id
   limit least(greatest(coalesce(p_limit, 8), 1), 100)
$$;

-- Default privileges hand new functions to anon and authenticated directly,
-- so a revoke from public alone closes nothing (CLAUDE.md). Everything is
-- revoked, then exactly the callers this needs are granted: the home page is
-- read signed out, so anon is deliberate.
revoke all on function public.top_saved_setlists(integer) from public, anon, authenticated;
grant execute on function public.top_saved_setlists(integer) to anon, authenticated, service_role;

comment on function public.top_saved_setlists(integer) is
  'Public setlists ranked by how many people other than the maker saved them. Totals only, never who.';
