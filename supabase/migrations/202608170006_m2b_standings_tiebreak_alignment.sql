-- Align persisted ranking with the domain policy: wins, tied-cohort head-to-head, difference, scored, seed/draw.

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
      membership.seed,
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
    group by membership.team_id, membership.seed
  ), head_to_head as (
    select
      team_metrics.*,
      coalesce((
        select count(*)::integer
        from public.matches tied_match
        join public.match_participants winning_side
          on winning_side.match_id = tied_match.id and winning_side.team_id = team_metrics.team_id
        join public.match_participants losing_side
          on losing_side.match_id = tied_match.id and losing_side.team_id <> team_metrics.team_id
        join metrics opponent_metrics
          on opponent_metrics.team_id = losing_side.team_id and opponent_metrics.wins = team_metrics.wins
        where tied_match.group_id = target_group_id
          and tied_match.status = 'finished'
          and tied_match.winner_team_id = team_metrics.team_id
      ), 0) as head_to_head_wins
    from metrics team_metrics
  ), ranked as (
    select
      head_to_head.*,
      row_number() over (
        order by wins desc, head_to_head_wins desc, (points_for - points_against) desc,
          points_for desc, seed asc nulls last, team_id
      )::integer as computed_rank
    from head_to_head
  )
  insert into public.standings (
    tournament_id, group_id, team_id, played, wins, losses, points_for, points_against,
    rank, tie_break, computed_at, source_version
  )
  select
    target_tournament_id, target_group_id, team_id, played, wins, losses, points_for, points_against,
    computed_rank,
    jsonb_build_object(
      'policy', 'wins_head_to_head_point_difference_points_for_seed',
      'head_to_head_wins', head_to_head_wins,
      'computed_by', 'database'
    ),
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

