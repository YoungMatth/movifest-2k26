-- M4: include the scoped start list in staff recovery state.

create or replace function public.get_shooting_staff_contest_state(target_contest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_contest public.shooting_contests%rowtype;
  v_role text;
begin
  select * into v_contest from public.shooting_contests where id = target_contest_id;
  if not found then raise exception 'SHOOTING_CONTEST_NOT_FOUND' using errcode = 'P0002'; end if;
  v_role := public.shooting_staff_role(v_contest.tournament_id);
  if v_role is null then raise exception 'SHOOTING_STAFF_REQUIRED' using errcode = '42501'; end if;
  return jsonb_build_object(
    'contestId', v_contest.id,
    'tournamentId', v_contest.tournament_id,
    'role', v_role,
    'revision', v_contest.version,
    'status', v_contest.status,
    'activeRoundId', v_contest.active_round_id,
    'currentRunId', v_contest.current_run_id,
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', participant.id,
        'playerId', participant.player_id,
        'displayName', coalesce(player.display_name, participant.guest_name),
        'sortOrder', participant.sort_order,
        'status', participant.status
      ) order by participant.sort_order)
      from public.shooting_participants participant
      left join public.players player on player.id = participant.player_id
      where participant.contest_id = v_contest.id
    ), '[]'::jsonb),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', round.id, 'status', round.status, 'scoringMode', round.scoring_mode,
        'scoringConfig', round.scoring_config, 'advancingCount', round.advancing_count
      ) order by round.sequence)
      from public.shooting_rounds round where round.contest_id = v_contest.id
    ), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', entry.id, 'roundId', entry.round_id, 'participantId', entry.participant_id,
        'qualificationState', entry.qualification_state, 'seedOrder', entry.seed_order
      ) order by entry.seed_order)
      from public.shooting_round_entries entry where entry.contest_id = v_contest.id
    ), '[]'::jsonb),
    'runs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', run.id, 'roundEntryId', run.round_entry_id, 'runType', run.run_type,
        'sequence', run.sequence, 'status', run.status, 'score', run.score, 'revision', run.revision
      ) order by run.created_at)
      from public.shooting_runs run where run.contest_id = v_contest.id and run.status <> 'void'
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_shooting_staff_contest_state(uuid) from public, anon;
grant execute on function public.get_shooting_staff_contest_state(uuid) to authenticated;
