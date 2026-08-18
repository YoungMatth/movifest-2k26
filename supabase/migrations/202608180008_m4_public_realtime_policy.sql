-- MOVIFEST 2K26 M4 public Realtime policy hardening.
-- The signal table is public, but its publication check must not require callers to
-- receive SELECT on the private contest tables.

create or replace function public.is_published_shooting_contest(
  target_contest_id uuid,
  target_tournament_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shooting_contests contest
    join public.tournaments tournament on tournament.id = contest.tournament_id
    where contest.id = target_contest_id
      and contest.tournament_id = target_tournament_id
      and contest.is_published
      and tournament.is_published
  )
$$;

drop policy shooting_updates_public_read on public.shooting_public_updates;
create policy shooting_updates_public_read on public.shooting_public_updates
  for select to anon, authenticated
  using (public.is_published_shooting_contest(contest_id, tournament_id));

revoke all on function public.is_published_shooting_contest(uuid, uuid) from public;
grant execute on function public.is_published_shooting_contest(uuid, uuid) to anon, authenticated;

