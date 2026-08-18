-- MOVIFEST 2K26 M4 Director creation and scoped operator recovery state.

create or replace function public.create_shooting_contest(
  target_tournament_id uuid,
  contest_slug text,
  contest_name text,
  contest_scheduled_at timestamptz,
  publish_contest boolean,
  reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_contest public.shooting_contests%rowtype;
begin
  if v_actor is null or public.shooting_staff_role(target_tournament_id) <> 'director' then
    raise exception 'SHOOTING_DIRECTOR_REQUIRED' using errcode = '42501';
  end if;
  if contest_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
     or char_length(btrim(contest_name)) not between 2 and 100
     or char_length(btrim(coalesce(reason, ''))) < 8
     or not exists (select 1 from public.tournaments where id = target_tournament_id) then
    raise exception 'SHOOTING_CONTEST_INPUT_INVALID' using errcode = '22023';
  end if;

  insert into public.shooting_contests (
    tournament_id, slug, name, scheduled_at, status, is_published
  ) values (
    target_tournament_id, contest_slug, btrim(contest_name), contest_scheduled_at,
    case when publish_contest then 'upcoming' else 'draft' end, publish_contest
  ) returning * into v_contest;

  insert into public.shooting_audit_events (
    tournament_id, contest_id, actor_id, actor_role, action, reason, before_state, after_state, delta
  ) values (
    target_tournament_id, v_contest.id, v_actor, 'director', 'contest_created', btrim(reason), '{}'::jsonb,
    jsonb_build_object('revision', v_contest.version, 'status', v_contest.status),
    jsonb_build_object('slug', v_contest.slug, 'name', v_contest.name, 'scheduledAt', v_contest.scheduled_at, 'isPublished', v_contest.is_published)
  );
  return jsonb_build_object('contestId', v_contest.id, 'revision', v_contest.version, 'commandType', 'create_contest');
end;
$$;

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

revoke all on function public.create_shooting_contest(uuid, text, text, timestamptz, boolean, text) from public, anon;
revoke all on function public.get_shooting_staff_contest_state(uuid) from public, anon;
grant execute on function public.create_shooting_contest(uuid, text, text, timestamptz, boolean, text) to authenticated;
grant execute on function public.get_shooting_staff_contest_state(uuid) to authenticated;

