-- Keep persisted public standings synchronized inside the same transaction as official match changes.

create or replace function public.recompute_group_standings(target_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_tournament_id uuid;
begin
  select tournament_id into target_tournament_id
  from public.groups
  where id = target_group_id;

  if target_tournament_id is null then
    return;
  end if;

  with metrics as (
    select
      membership.team_id,
      count(match_row.id) filter (where own_side.id is not null)::integer as played,
      count(match_row.id) filter (where own_side.id is not null and match_row.winner_team_id = membership.team_id)::integer as wins,
      count(match_row.id) filter (where own_side.id is not null and match_row.winner_team_id <> membership.team_id)::integer as losses,
      coalesce(sum(own_side.score) filter (where own_side.id is not null), 0)::integer as points_for,
      coalesce(sum(other_side.score) filter (where own_side.id is not null), 0)::integer as points_against,
      coalesce(max(match_row.version) filter (where own_side.id is not null), 1)::integer as source_version
    from public.group_memberships membership
    left join public.matches match_row
      on match_row.group_id = membership.group_id and match_row.status = 'finished'
    left join public.match_participants own_side
      on own_side.match_id = match_row.id and own_side.team_id = membership.team_id
    left join public.match_participants other_side
      on other_side.match_id = match_row.id and other_side.team_id <> membership.team_id
    where membership.group_id = target_group_id
    group by membership.team_id
  ), ranked as (
    select
      metrics.*,
      row_number() over (
        order by wins desc, (points_for - points_against) desc, points_for desc, team_id
      )::integer as computed_rank
    from metrics
  )
  insert into public.standings (
    tournament_id, group_id, team_id, played, wins, losses, points_for, points_against,
    rank, tie_break, computed_at, source_version
  )
  select
    target_tournament_id, target_group_id, team_id, played, wins, losses, points_for, points_against,
    computed_rank,
    jsonb_build_object('policy', 'wins_point_difference_points_for', 'computed_by', 'database'),
    statement_timestamp(), source_version
  from ranked
  on conflict (group_id, team_id) do update set
    played = excluded.played,
    wins = excluded.wins,
    losses = excluded.losses,
    points_for = excluded.points_for,
    points_against = excluded.points_against,
    rank = excluded.rank,
    tie_break = excluded.tie_break,
    computed_at = excluded.computed_at,
    source_version = excluded.source_version;
end;
$$;

revoke all on function public.recompute_group_standings(uuid) from public, anon, authenticated;

create or replace function public.refresh_standings_after_match_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.group_id is not null and old.group_id is distinct from new.group_id then
    perform public.recompute_group_standings(old.group_id);
  end if;
  if new.group_id is not null and (old.status = 'finished' or new.status = 'finished') then
    perform public.recompute_group_standings(new.group_id);
  end if;
  return null;
end;
$$;

create or replace function public.refresh_standings_after_participant_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_group_id uuid;
  target_status text;
begin
  select group_id, status into target_group_id, target_status
  from public.matches
  where id = coalesce(new.match_id, old.match_id);
  if target_group_id is not null and target_status = 'finished' then
    perform public.recompute_group_standings(target_group_id);
  end if;
  return null;
end;
$$;

revoke all on function public.refresh_standings_after_match_change() from public, anon, authenticated;
revoke all on function public.refresh_standings_after_participant_change() from public, anon, authenticated;

create trigger matches_refresh_group_standings
  after update of status, winner_team_id, group_id, version on public.matches
  for each row execute function public.refresh_standings_after_match_change();

create trigger participants_refresh_group_standings
  after update of score on public.match_participants
  for each row execute function public.refresh_standings_after_participant_change();

