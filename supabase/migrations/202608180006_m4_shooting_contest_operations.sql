-- MOVIFEST 2K26 M4 3PT public feeds, configurable scoring, and staff commands.

create or replace function public.shooting_scoring_config_is_valid(p_mode text, p_config jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_unit jsonb;
  v_ids text[] := array[]::text[];
  v_id text;
  v_attempts integer;
  v_bonus_attempts integer;
begin
  if jsonb_typeof(p_config) <> 'object' then return false; end if;
  if p_mode = 'simple' then
    return jsonb_typeof(p_config->'minScore') = 'number'
      and jsonb_typeof(p_config->'maxScore') = 'number'
      and (p_config->>'minScore')::integer >= 0
      and (p_config->>'maxScore')::integer between 1 and 500
      and (p_config->>'maxScore')::integer >= (p_config->>'minScore')::integer;
  end if;
  if p_mode <> 'detailed' or jsonb_typeof(p_config->'units') <> 'array'
     or jsonb_array_length(p_config->'units') not between 1 and 30 then return false; end if;

  for v_unit in select value from jsonb_array_elements(p_config->'units') loop
    if jsonb_typeof(v_unit) <> 'object'
       or jsonb_typeof(v_unit->'id') <> 'string'
       or jsonb_typeof(v_unit->'label') <> 'string'
       or jsonb_typeof(v_unit->'attempts') <> 'number'
       or jsonb_typeof(v_unit->'pointValue') <> 'number'
       or (v_unit ? 'bonusAttempts' and jsonb_typeof(v_unit->'bonusAttempts') <> 'number')
       or (v_unit ? 'bonusPointValue' and jsonb_typeof(v_unit->'bonusPointValue') <> 'number') then return false; end if;
    v_id := v_unit->>'id';
    v_attempts := (v_unit->>'attempts')::integer;
    v_bonus_attempts := coalesce((v_unit->>'bonusAttempts')::integer, 0);
    if v_id !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
       or char_length(v_unit->>'label') not between 1 and 40
       or v_attempts not between 1 and 50
       or (v_unit->>'pointValue')::integer not between 0 and 10
       or v_bonus_attempts not between 0 and v_attempts
       or coalesce((v_unit->>'bonusPointValue')::integer, 0) not between 0 and 20
       or v_id = any(v_ids) then return false; end if;
    v_ids := array_append(v_ids, v_id);
  end loop;
  return true;
exception when others then
  return false;
end;
$$;

create or replace function public.calculate_shooting_detailed_score(p_config jsonb, p_breakdown jsonb)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_unit jsonb;
  v_result jsonb;
  v_attempts integer;
  v_bonus_attempts integer;
  v_made integer;
  v_bonus_made integer;
  v_total integer := 0;
begin
  if not public.shooting_scoring_config_is_valid('detailed', p_config)
     or jsonb_typeof(p_breakdown) <> 'object'
     or jsonb_typeof(p_breakdown->'units') <> 'array'
     or jsonb_array_length(p_breakdown->'units') <> jsonb_array_length(p_config->'units') then
    raise exception 'SHOOTING_BREAKDOWN_INVALID' using errcode = '22023';
  end if;

  for v_unit in select value from jsonb_array_elements(p_config->'units') loop
    select value into v_result
    from jsonb_array_elements(p_breakdown->'units')
    where value->>'id' = v_unit->>'id';
    if v_result is null
       or jsonb_typeof(v_result->'made') <> 'number'
       or jsonb_typeof(v_result->'bonusMade') <> 'number' then
      raise exception 'SHOOTING_BREAKDOWN_INVALID' using errcode = '22023';
    end if;
    v_attempts := (v_unit->>'attempts')::integer;
    v_bonus_attempts := coalesce((v_unit->>'bonusAttempts')::integer, 0);
    v_made := (v_result->>'made')::integer;
    v_bonus_made := (v_result->>'bonusMade')::integer;
    if v_made not between 0 and (v_attempts - v_bonus_attempts)
       or v_bonus_made not between 0 and v_bonus_attempts then
      raise exception 'SHOOTING_BREAKDOWN_OUT_OF_RANGE' using errcode = '22023';
    end if;
    v_total := v_total
      + v_made * (v_unit->>'pointValue')::integer
      + v_bonus_made * coalesce((v_unit->>'bonusPointValue')::integer, 0);
  end loop;
  return v_total;
end;
$$;

create or replace function public.shooting_contest_public_payload(p_contest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_contest public.shooting_contests%rowtype;
  v_rounds jsonb;
  v_participants jsonb;
  v_entries jsonb;
  v_runs jsonb;
  v_winner jsonb;
begin
  select * into v_contest from public.shooting_contests where id = p_contest_id;
  if not found then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', round.id,
    'name', round.name,
    'label', round.label,
    'sequence', round.sequence,
    'status', round.status,
    'advancingCount', round.advancing_count,
    'scoringMode', round.scoring_mode,
    'openedAt', round.opened_at,
    'completedAt', round.completed_at
  ) order by round.sequence), '[]'::jsonb)
  into v_rounds
  from public.shooting_rounds round where round.contest_id = p_contest_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', participant.id,
    'playerId', participant.player_id,
    'displayName', coalesce(player.display_name, participant.guest_name),
    'teamName', coalesce(team.name, participant.guest_team_name),
    'teamShortName', team.short_name,
    'isGuest', participant.player_id is null,
    'sortOrder', participant.sort_order,
    'status', participant.status
  ) order by participant.sort_order), '[]'::jsonb)
  into v_participants
  from public.shooting_participants participant
  left join public.players player on player.id = participant.player_id and player.tournament_id = participant.tournament_id
  left join lateral (
    select roster_team.name, roster_team.short_name
    from public.team_roster_entries roster
    join public.teams roster_team on roster_team.id = roster.team_id and roster_team.tournament_id = roster.tournament_id
    where roster.player_id = participant.player_id
      and roster.tournament_id = participant.tournament_id
      and roster.status = 'approved' and roster.role <> 'coach'
    limit 1
  ) team on true
  where participant.contest_id = p_contest_id and participant.status = 'active';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', entry.id,
    'roundId', entry.round_id,
    'participantId', entry.participant_id,
    'seedOrder', entry.seed_order,
    'qualificationState', entry.qualification_state,
    'confirmedRank', entry.confirmed_rank,
    'tieResolutionOrder', entry.tie_resolution_order
  ) order by round.sequence, entry.seed_order), '[]'::jsonb)
  into v_entries
  from public.shooting_round_entries entry
  join public.shooting_rounds round on round.id = entry.round_id
  where entry.contest_id = p_contest_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', run.id,
    'roundId', run.round_id,
    'roundEntryId', run.round_entry_id,
    'participantId', run.participant_id,
    'runType', run.run_type,
    'sequence', run.sequence,
    'status', run.status,
    'score', run.score,
    'revision', run.revision,
    'startedAt', run.started_at,
    'completedAt', run.completed_at
  ) order by round.sequence, entry.seed_order, run.run_type, run.sequence), '[]'::jsonb)
  into v_runs
  from public.shooting_runs run
  join public.shooting_round_entries entry on entry.id = run.round_entry_id
  join public.shooting_rounds round on round.id = run.round_id
  where run.contest_id = p_contest_id and run.status <> 'void';

  if v_contest.winner_participant_id is not null then
    select jsonb_build_object(
      'participantId', participant.id,
      'displayName', coalesce(player.display_name, participant.guest_name),
      'teamName', coalesce(team.name, participant.guest_team_name),
      'teamShortName', team.short_name,
      'score', (
        select run.score from public.shooting_runs run
        join public.shooting_rounds round on round.id = run.round_id
        where run.contest_id = p_contest_id and run.participant_id = participant.id and run.status = 'complete'
        order by round.sequence desc, run.run_type desc, run.sequence desc limit 1
      )
    ) into v_winner
    from public.shooting_participants participant
    left join public.players player on player.id = participant.player_id
    left join lateral (
      select roster_team.name, roster_team.short_name
      from public.team_roster_entries roster join public.teams roster_team on roster_team.id = roster.team_id
      where roster.player_id = participant.player_id and roster.status = 'approved' and roster.role <> 'coach' limit 1
    ) team on true
    where participant.id = v_contest.winner_participant_id;
  end if;

  return jsonb_build_object(
    'contest', jsonb_build_object(
      'id', v_contest.id,
      'tournamentId', v_contest.tournament_id,
      'slug', v_contest.slug,
      'name', v_contest.name,
      'scheduledAt', v_contest.scheduled_at,
      'status', v_contest.status,
      'activeRoundId', v_contest.active_round_id,
      'currentRunId', v_contest.current_run_id,
      'winnerParticipantId', v_contest.winner_participant_id,
      'version', v_contest.version,
      'startedAt', v_contest.started_at,
      'completedAt', v_contest.completed_at,
      'updatedAt', v_contest.updated_at
    ),
    'rounds', v_rounds,
    'participants', v_participants,
    'entries', v_entries,
    'runs', v_runs,
    'winner', v_winner,
    'updatedAt', v_contest.updated_at
  );
end;
$$;

create or replace function public.get_shooting_public_feed(tournament_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tournament_id uuid;
  v_featured_id uuid;
  v_archive jsonb;
  v_upcoming jsonb;
begin
  select id into v_tournament_id from public.tournaments
  where slug = tournament_slug and is_published;
  if v_tournament_id is null then
    raise exception 'SHOOTING_TOURNAMENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  select id into v_featured_id
  from public.shooting_contests
  where tournament_id = v_tournament_id and is_published and status <> 'cancelled'
  order by case status when 'live' then 1 when 'review' then 2 when 'upcoming' then 3 when 'draft' then 4 else 5 end,
           scheduled_at desc
  limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'contestId', contest.id,
    'name', contest.name,
    'scheduledAt', contest.scheduled_at,
    'status', contest.status,
    'winner', case when winner.id is null then null else jsonb_build_object(
      'participantId', winner.id,
      'displayName', coalesce(player.display_name, winner.guest_name),
      'teamName', coalesce(team.name, winner.guest_team_name),
      'teamShortName', team.short_name,
      'score', (
        select run.score from public.shooting_runs run join public.shooting_rounds round on round.id = run.round_id
        where run.contest_id = contest.id and run.participant_id = winner.id and run.status = 'complete'
        order by round.sequence desc, run.run_type desc, run.sequence desc limit 1
      )
    ) end
  ) order by contest.completed_at desc nulls last), '[]'::jsonb)
  into v_archive
  from public.shooting_contests contest
  left join public.shooting_participants winner on winner.id = contest.winner_participant_id
  left join public.players player on player.id = winner.player_id
  left join lateral (
    select roster_team.name, roster_team.short_name
    from public.team_roster_entries roster join public.teams roster_team on roster_team.id = roster.team_id
    where roster.player_id = winner.player_id and roster.status = 'approved' and roster.role <> 'coach' limit 1
  ) team on true
  where contest.tournament_id = v_tournament_id and contest.is_published and contest.status = 'complete'
    and contest.id is distinct from v_featured_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'contestId', contest.id,
    'name', contest.name,
    'scheduledAt', contest.scheduled_at,
    'status', contest.status
  ) order by contest.scheduled_at), '[]'::jsonb)
  into v_upcoming
  from public.shooting_contests contest
  where contest.tournament_id = v_tournament_id and contest.is_published
    and contest.status in ('draft', 'upcoming') and contest.id is distinct from v_featured_id;

  return jsonb_build_object(
    'featured', case when v_featured_id is null then null else public.shooting_contest_public_payload(v_featured_id) end,
    'upcoming', v_upcoming,
    'archive', v_archive,
    'updatedAt', now()
  );
end;
$$;

create or replace function public.shooting_staff_role(p_tournament_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select membership.role
  from public.tournament_memberships membership
  where membership.tournament_id = p_tournament_id
    and membership.profile_id = auth.uid()
    and membership.is_active
    and membership.role in ('director', 'scorekeeper')
  order by case membership.role when 'director' then 1 else 2 end
  limit 1
$$;

create or replace function public.get_shooting_admin_dashboard(target_tournament_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_contest_id uuid;
  v_slug text;
  v_feed jsonb;
begin
  v_role := public.shooting_staff_role(target_tournament_id);
  if v_role is null then raise exception 'SHOOTING_STAFF_REQUIRED' using errcode = '42501'; end if;
  select slug into v_slug from public.tournaments where id = target_tournament_id;
  select id into v_contest_id from public.shooting_contests
  where tournament_id = target_tournament_id and status <> 'cancelled'
  order by case status when 'live' then 1 when 'review' then 2 when 'upcoming' then 3 when 'draft' then 4 else 5 end,
           scheduled_at desc limit 1;
  v_feed := case when v_contest_id is null then null else public.shooting_contest_public_payload(v_contest_id) end;

  return jsonb_build_object(
    'role', v_role,
    'tournamentId', target_tournament_id,
    'feed', v_feed,
    'roundConfigurations', coalesce((
      select jsonb_agg(jsonb_build_object('roundId', round.id, 'scoringConfig', round.scoring_config) order by round.sequence)
      from public.shooting_rounds round where round.contest_id = v_contest_id
    ), '[]'::jsonb),
    'candidatePlayers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'playerId', player.id,
        'displayName', player.display_name,
        'teamName', team.name,
        'teamShortName', team.short_name,
        'alreadyParticipant', exists (
          select 1 from public.shooting_participants participant
          where participant.contest_id = v_contest_id and participant.player_id = player.id and participant.status = 'active'
        )
      ) order by player.display_name)
      from public.players player
      join public.team_roster_entries roster on roster.player_id = player.id and roster.tournament_id = player.tournament_id and roster.status = 'approved' and roster.role <> 'coach'
      join public.teams team on team.id = roster.team_id and team.tournament_id = roster.tournament_id
      where player.tournament_id = target_tournament_id and player.is_published
    ), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', audit.id,
        'action', audit.action,
        'actorRole', audit.actor_role,
        'reason', audit.reason,
        'delta', audit.delta,
        'createdAt', audit.created_at
      ) order by audit.created_at desc)
      from (select * from public.shooting_audit_events where contest_id = v_contest_id order by created_at desc limit 60) audit
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.execute_shooting_command(
  p_contest_id uuid,
  p_command_type text,
  p_expected_revision integer,
  p_idempotency_key uuid,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_contest public.shooting_contests%rowtype;
  v_round public.shooting_rounds%rowtype;
  v_run public.shooting_runs%rowtype;
  v_entry public.shooting_round_entries%rowtype;
  v_participant public.shooting_participants%rowtype;
  v_existing public.shooting_command_receipts%rowtype;
  v_round_id uuid;
  v_run_id uuid;
  v_entry_id uuid;
  v_participant_id uuid;
  v_next_round_id uuid;
  v_score integer;
  v_sort integer;
  v_reason text := nullif(btrim(coalesce(p_payload->>'reason', '')), '');
  v_before jsonb;
  v_after jsonb;
  v_result jsonb;
  v_action text := p_command_type;
  v_selected_count integer;
  v_started_before timestamptz;
begin
  if v_actor is null then raise exception 'SHOOTING_AUTH_REQUIRED' using errcode = '42501'; end if;
  if jsonb_typeof(p_payload) <> 'object' or p_expected_revision < 1 then
    raise exception 'SHOOTING_COMMAND_INVALID' using errcode = '22023';
  end if;

  select * into v_existing from public.shooting_command_receipts
  where actor_id = v_actor and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.contest_id <> p_contest_id or v_existing.command_type <> p_command_type
       or v_existing.expected_revision <> p_expected_revision or v_existing.payload <> p_payload then
      raise exception 'SHOOTING_IDEMPOTENCY_CONFLICT' using errcode = 'PT409';
    end if;
    return v_existing.result;
  end if;

  select * into v_contest from public.shooting_contests where id = p_contest_id for update;
  if not found then raise exception 'SHOOTING_CONTEST_NOT_FOUND' using errcode = 'P0002'; end if;
  v_role := public.shooting_staff_role(v_contest.tournament_id);
  if v_role is null then raise exception 'SHOOTING_STAFF_REQUIRED' using errcode = '42501'; end if;
  if p_command_type not in ('select_current_run', 'submit_run') and v_role <> 'director' then
    raise exception 'SHOOTING_DIRECTOR_REQUIRED' using errcode = '42501';
  end if;
  if v_contest.version <> p_expected_revision then
    raise exception 'SHOOTING_REVISION_CONFLICT' using errcode = 'PT409', detail = 'REVISION_CONFLICT';
  end if;

  v_before := jsonb_build_object(
    'revision', v_contest.version, 'status', v_contest.status,
    'activeRoundId', v_contest.active_round_id, 'currentRunId', v_contest.current_run_id,
    'winnerParticipantId', v_contest.winner_participant_id
  );
  v_started_before := v_contest.started_at;

  if p_command_type = 'update_contest' then
    if v_contest.status in ('live', 'complete', 'cancelled') then raise exception 'SHOOTING_CONTEST_LOCKED' using errcode = 'P0001'; end if;
    if v_reason is null or char_length(v_reason) < 8 then raise exception 'SHOOTING_REASON_REQUIRED' using errcode = '22023'; end if;
    update public.shooting_contests set
      name = case when p_payload ? 'name' then btrim(p_payload->>'name') else name end,
      scheduled_at = case when p_payload ? 'scheduledAt' then (p_payload->>'scheduledAt')::timestamptz else scheduled_at end,
      is_published = case when p_payload ? 'isPublished' then (p_payload->>'isPublished')::boolean else is_published end,
      status = case when status = 'draft' and coalesce((p_payload->>'isPublished')::boolean, false) then 'upcoming' else status end
    where id = p_contest_id;
    v_action := 'contest_configured';

  elsif p_command_type = 'add_registered_participant' then
    if v_contest.started_at is not null or v_contest.status in ('live', 'review', 'complete', 'cancelled') then raise exception 'SHOOTING_PARTICIPANTS_LOCKED' using errcode = 'P0001'; end if;
    v_participant_id := (p_payload->>'playerId')::uuid;
    if not exists (
      select 1 from public.players player
      join public.team_roster_entries roster on roster.player_id = player.id and roster.tournament_id = player.tournament_id
      where player.id = v_participant_id and player.tournament_id = v_contest.tournament_id and player.is_published
        and roster.status = 'approved' and roster.role <> 'coach'
    ) then raise exception 'SHOOTING_PLAYER_INELIGIBLE' using errcode = '22023'; end if;
    select coalesce(max(sort_order), 0) + 1 into v_sort from public.shooting_participants where contest_id = p_contest_id;
    insert into public.shooting_participants (tournament_id, contest_id, player_id, sort_order)
    values (v_contest.tournament_id, p_contest_id, v_participant_id, v_sort)
    returning id into v_participant_id;
    v_action := 'participant_added';

  elsif p_command_type = 'add_guest_participant' then
    if v_contest.started_at is not null or v_contest.status in ('live', 'review', 'complete', 'cancelled') then raise exception 'SHOOTING_PARTICIPANTS_LOCKED' using errcode = 'P0001'; end if;
    if char_length(btrim(coalesce(p_payload->>'guestName', ''))) not between 2 and 100 then raise exception 'SHOOTING_GUEST_INVALID' using errcode = '22023'; end if;
    select coalesce(max(sort_order), 0) + 1 into v_sort from public.shooting_participants where contest_id = p_contest_id;
    insert into public.shooting_participants (tournament_id, contest_id, guest_name, guest_team_name, sort_order)
    values (v_contest.tournament_id, p_contest_id, btrim(p_payload->>'guestName'), nullif(btrim(p_payload->>'guestTeamName'), ''), v_sort)
    returning id into v_participant_id;
    v_action := 'participant_added';

  elsif p_command_type = 'remove_participant' then
    if v_contest.started_at is not null then raise exception 'SHOOTING_PARTICIPANTS_LOCKED' using errcode = 'P0001'; end if;
    if v_reason is null or char_length(v_reason) < 8 then raise exception 'SHOOTING_REASON_REQUIRED' using errcode = '22023'; end if;
    v_participant_id := (p_payload->>'participantId')::uuid;
    select * into v_participant from public.shooting_participants where id = v_participant_id and contest_id = p_contest_id for update;
    if not found then raise exception 'SHOOTING_PARTICIPANT_NOT_FOUND' using errcode = 'P0002'; end if;
    delete from public.shooting_participants where id = v_participant_id;
    v_action := 'participant_removed';

  elsif p_command_type = 'reorder_participant' then
    if v_contest.started_at is not null then raise exception 'SHOOTING_PARTICIPANTS_LOCKED' using errcode = 'P0001'; end if;
    v_participant_id := (p_payload->>'participantId')::uuid;
    v_sort := (p_payload->>'sortOrder')::integer;
    if v_sort < 1 then raise exception 'SHOOTING_ORDER_INVALID' using errcode = '22023'; end if;
    update public.shooting_participants set sort_order = v_sort where id = v_participant_id and contest_id = p_contest_id;
    if not found then raise exception 'SHOOTING_PARTICIPANT_NOT_FOUND' using errcode = 'P0002'; end if;
    v_action := 'participant_reordered';

  elsif p_command_type = 'create_round' then
    if v_contest.status in ('complete', 'cancelled') then raise exception 'SHOOTING_CONTEST_LOCKED' using errcode = 'P0001'; end if;
    if not public.shooting_scoring_config_is_valid(p_payload->>'scoringMode', p_payload->'scoringConfig') then
      raise exception 'SHOOTING_SCORING_CONFIG_INVALID' using errcode = '22023';
    end if;
    select coalesce(max(sequence), 0) + 1 into v_sort from public.shooting_rounds where contest_id = p_contest_id;
    insert into public.shooting_rounds (tournament_id, contest_id, name, label, sequence, advancing_count, scoring_mode, scoring_config)
    values (
      v_contest.tournament_id, p_contest_id, btrim(p_payload->>'name'), upper(btrim(p_payload->>'label')), v_sort,
      nullif(p_payload->>'advancingCount', '')::integer, p_payload->>'scoringMode', p_payload->'scoringConfig'
    ) returning id into v_round_id;
    v_action := 'round_created';

  elsif p_command_type = 'update_round' then
    if v_reason is null or char_length(v_reason) < 8 then raise exception 'SHOOTING_REASON_REQUIRED' using errcode = '22023'; end if;
    v_round_id := (p_payload->>'roundId')::uuid;
    select * into v_round from public.shooting_rounds where id = v_round_id and contest_id = p_contest_id for update;
    if not found then raise exception 'SHOOTING_ROUND_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_round.status not in ('draft', 'upcoming') then raise exception 'SHOOTING_ROUND_LOCKED' using errcode = 'P0001'; end if;
    if not public.shooting_scoring_config_is_valid(p_payload->>'scoringMode', p_payload->'scoringConfig') then raise exception 'SHOOTING_SCORING_CONFIG_INVALID' using errcode = '22023'; end if;
    update public.shooting_rounds set name = btrim(p_payload->>'name'), label = upper(btrim(p_payload->>'label')),
      advancing_count = nullif(p_payload->>'advancingCount', '')::integer,
      scoring_mode = p_payload->>'scoringMode', scoring_config = p_payload->'scoringConfig'
    where id = v_round_id;
    v_action := 'round_configured';

  elsif p_command_type = 'open_round' then
    v_round_id := (p_payload->>'roundId')::uuid;
    select * into v_round from public.shooting_rounds where id = v_round_id and contest_id = p_contest_id for update;
    if not found or v_round.status not in ('draft', 'upcoming') then raise exception 'SHOOTING_ROUND_NOT_OPENABLE' using errcode = 'P0001'; end if;
    if exists (select 1 from public.shooting_rounds where contest_id = p_contest_id and status = 'active') then raise exception 'SHOOTING_ROUND_ALREADY_ACTIVE' using errcode = 'P0001'; end if;
    if exists (select 1 from public.shooting_rounds where contest_id = p_contest_id and sequence < v_round.sequence and status <> 'complete') then raise exception 'SHOOTING_PRIOR_ROUND_INCOMPLETE' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.shooting_round_entries where round_id = v_round_id) then
      if v_round.sequence <> 1 then raise exception 'SHOOTING_QUALIFIERS_NOT_CONFIRMED' using errcode = 'P0001'; end if;
      insert into public.shooting_round_entries (tournament_id, contest_id, round_id, participant_id, seed_order)
      select v_contest.tournament_id, p_contest_id, v_round_id, participant.id, row_number() over (order by participant.sort_order)
      from public.shooting_participants participant where participant.contest_id = p_contest_id and participant.status = 'active';
    end if;
    if not exists (select 1 from public.shooting_round_entries where round_id = v_round_id) then raise exception 'SHOOTING_ROUND_EMPTY' using errcode = 'P0001'; end if;
    update public.shooting_rounds set status = 'active', opened_at = coalesce(opened_at, now()), completed_at = null where id = v_round_id;
    update public.shooting_contests set status = 'live', active_round_id = v_round_id, started_at = coalesce(started_at, now()), completed_at = null where id = p_contest_id;
    v_action := case when v_started_before is null then 'contest_started' else 'round_opened' end;

  elsif p_command_type = 'select_current_run' then
    if v_contest.status <> 'live' or v_contest.active_round_id is null then raise exception 'SHOOTING_ROUND_NOT_ACTIVE' using errcode = 'P0001'; end if;
    v_entry_id := (p_payload->>'roundEntryId')::uuid;
    select * into v_entry from public.shooting_round_entries where id = v_entry_id and round_id = v_contest.active_round_id for update;
    if not found then raise exception 'SHOOTING_ENTRY_NOT_FOUND' using errcode = 'P0002'; end if;
    select * into v_run from public.shooting_runs
      where round_entry_id = v_entry_id and status in ('queued', 'live')
      order by case run_type when 'tie_break' then 1 else 2 end, sequence desc limit 1 for update;
    if not found then
      if exists (select 1 from public.shooting_runs where round_entry_id = v_entry_id and run_type = 'primary' and status = 'complete') then
        raise exception 'SHOOTING_RUN_ALREADY_COMPLETE' using errcode = 'P0001';
      end if;
      insert into public.shooting_runs (tournament_id, contest_id, round_id, round_entry_id, participant_id, run_type, sequence, status, started_at)
      values (v_contest.tournament_id, p_contest_id, v_contest.active_round_id, v_entry.id, v_entry.participant_id, 'primary', 1, 'live', now())
      returning * into v_run;
    else
      update public.shooting_runs set status = 'queued' where contest_id = p_contest_id and status = 'live' and id <> v_run.id;
      update public.shooting_runs set status = 'live', started_at = coalesce(started_at, now()) where id = v_run.id returning * into v_run;
    end if;
    update public.shooting_contests set current_run_id = v_run.id where id = p_contest_id;
    v_run_id := v_run.id; v_participant_id := v_entry.participant_id; v_round_id := v_entry.round_id;
    v_action := 'current_shooter_selected';

  elsif p_command_type in ('submit_run', 'correct_run') then
    v_run_id := (p_payload->>'runId')::uuid;
    select * into v_run from public.shooting_runs where id = v_run_id and contest_id = p_contest_id for update;
    if not found then raise exception 'SHOOTING_RUN_NOT_FOUND' using errcode = 'P0002'; end if;
    select * into v_round from public.shooting_rounds where id = v_run.round_id;
    if p_command_type = 'submit_run' then
      if v_round.status <> 'active' or v_run.status not in ('queued', 'live') or v_contest.current_run_id is distinct from v_run.id then raise exception 'SHOOTING_RUN_NOT_ACTIVE' using errcode = 'P0001'; end if;
    else
      if v_role <> 'director' or v_run.status <> 'complete' then raise exception 'SHOOTING_CORRECTION_DENIED' using errcode = '42501'; end if;
      if v_reason is null or char_length(v_reason) < 8 then raise exception 'SHOOTING_REASON_REQUIRED' using errcode = '22023'; end if;
    end if;
    if v_round.scoring_mode = 'simple' then
      v_score := (p_payload->>'score')::integer;
      if v_score < (v_round.scoring_config->>'minScore')::integer or v_score > (v_round.scoring_config->>'maxScore')::integer then raise exception 'SHOOTING_SCORE_OUT_OF_RANGE' using errcode = '22023'; end if;
    else
      v_score := public.calculate_shooting_detailed_score(v_round.scoring_config, p_payload->'scoreBreakdown');
    end if;
    update public.shooting_runs set score = v_score,
      score_breakdown = case when v_round.scoring_mode = 'detailed' then p_payload->'scoreBreakdown' else null end,
      status = 'complete', started_at = coalesce(started_at, now()), completed_at = coalesce(completed_at, now()), revision = revision + 1
    where id = v_run.id;
    if p_command_type = 'submit_run' then update public.shooting_contests set current_run_id = null where id = p_contest_id; end if;
    v_participant_id := v_run.participant_id; v_round_id := v_run.round_id;
    v_action := case when p_command_type = 'submit_run' then 'run_submitted' else 'score_corrected' end;

  elsif p_command_type = 'create_tiebreak_run' then
    if v_reason is null or char_length(v_reason) < 8 then raise exception 'SHOOTING_REASON_REQUIRED' using errcode = '22023'; end if;
    v_entry_id := (p_payload->>'roundEntryId')::uuid;
    select * into v_entry from public.shooting_round_entries where id = v_entry_id and contest_id = p_contest_id for update;
    if not found then raise exception 'SHOOTING_ENTRY_NOT_FOUND' using errcode = 'P0002'; end if;
    select * into v_round from public.shooting_rounds where id = v_entry.round_id for update;
    if v_round.status not in ('review', 'active') then raise exception 'SHOOTING_TIEBREAK_NOT_ALLOWED' using errcode = 'P0001'; end if;
    select coalesce(max(sequence), 0) + 1 into v_sort from public.shooting_runs where round_entry_id = v_entry_id and run_type = 'tie_break';
    insert into public.shooting_runs (tournament_id, contest_id, round_id, round_entry_id, participant_id, run_type, sequence)
    values (v_contest.tournament_id, p_contest_id, v_entry.round_id, v_entry.id, v_entry.participant_id, 'tie_break', v_sort)
    returning id into v_run_id;
    update public.shooting_rounds set status = 'active', completed_at = null where id = v_entry.round_id;
    update public.shooting_contests set status = 'live', active_round_id = v_entry.round_id where id = p_contest_id;
    v_round_id := v_entry.round_id; v_participant_id := v_entry.participant_id;
    v_action := 'tie_break_created';

  elsif p_command_type = 'complete_round' then
    v_round_id := coalesce((p_payload->>'roundId')::uuid, v_contest.active_round_id);
    select * into v_round from public.shooting_rounds where id = v_round_id and contest_id = p_contest_id for update;
    if not found or v_round.status <> 'active' then raise exception 'SHOOTING_ROUND_NOT_ACTIVE' using errcode = 'P0001'; end if;
    if exists (
      select 1 from public.shooting_round_entries entry
      where entry.round_id = v_round_id and not exists (
        select 1 from public.shooting_runs run where run.round_entry_id = entry.id and run.run_type = 'primary' and run.status = 'complete'
      )
    ) then raise exception 'SHOOTING_RUNS_INCOMPLETE' using errcode = 'P0001'; end if;
    update public.shooting_round_entries set qualification_state = 'waiting', confirmed_rank = null where round_id = v_round_id;
    with scores as (
      select entry.id,
        max(run.score) filter (where run.run_type = 'primary' and run.status = 'complete') primary_score,
        max(run.score) filter (where run.run_type = 'tie_break' and run.status = 'complete') tie_score,
        entry.tie_resolution_order
      from public.shooting_round_entries entry left join public.shooting_runs run on run.round_entry_id = entry.id
      where entry.round_id = v_round_id group by entry.id, entry.tie_resolution_order
    ), duplicates as (
      select primary_score, tie_score, count(*) from scores
      where tie_resolution_order is null group by primary_score, tie_score having count(*) > 1
    )
    update public.shooting_round_entries entry set qualification_state = 'tied'
    from scores score join duplicates duplicate
      on duplicate.primary_score = score.primary_score and duplicate.tie_score is not distinct from score.tie_score
    where entry.id = score.id;
    update public.shooting_rounds set status = 'review', completed_at = now() where id = v_round_id;
    update public.shooting_contests set status = 'review', current_run_id = null, active_round_id = v_round_id where id = p_contest_id;
    v_action := 'round_completed';

  elsif p_command_type = 'resolve_tie' then
    if v_reason is null or char_length(v_reason) < 8 or jsonb_typeof(p_payload->'participantIds') <> 'array' then raise exception 'SHOOTING_TIE_RESOLUTION_INVALID' using errcode = '22023'; end if;
    v_round_id := (p_payload->>'roundId')::uuid;
    if not exists (select 1 from public.shooting_rounds where id = v_round_id and contest_id = p_contest_id and status = 'review') then raise exception 'SHOOTING_ROUND_NOT_IN_REVIEW' using errcode = 'P0001'; end if;
    with chosen as (
      select value::uuid participant_id, ordinality::integer resolution_order
      from jsonb_array_elements_text(p_payload->'participantIds') with ordinality
    )
    update public.shooting_round_entries entry set tie_resolution_order = chosen.resolution_order, qualification_state = 'waiting'
    from chosen where entry.round_id = v_round_id and entry.participant_id = chosen.participant_id;
    if not found then raise exception 'SHOOTING_TIE_PARTICIPANTS_INVALID' using errcode = '22023'; end if;
    v_action := 'tie_resolved';

  elsif p_command_type = 'confirm_qualifiers' then
    if v_reason is null or char_length(v_reason) < 8 or jsonb_typeof(p_payload->'participantIds') <> 'array' then raise exception 'SHOOTING_QUALIFIERS_INVALID' using errcode = '22023'; end if;
    v_round_id := (p_payload->>'roundId')::uuid;
    select * into v_round from public.shooting_rounds where id = v_round_id and contest_id = p_contest_id for update;
    if not found or v_round.status <> 'review' then raise exception 'SHOOTING_ROUND_NOT_IN_REVIEW' using errcode = 'P0001'; end if;
    select jsonb_array_length(p_payload->'participantIds') into v_selected_count;
    if v_round.advancing_count is not null and v_selected_count <> v_round.advancing_count then
      raise exception 'SHOOTING_QUALIFIER_COUNT_INVALID' using errcode = '22023';
    end if;
    if (select count(distinct value) from jsonb_array_elements_text(p_payload->'participantIds')) <> v_selected_count then raise exception 'SHOOTING_QUALIFIERS_DUPLICATE' using errcode = '22023'; end if;
    if exists (
      select 1 from jsonb_array_elements_text(p_payload->'participantIds') selected
      where not exists (select 1 from public.shooting_round_entries entry where entry.round_id = v_round_id and entry.participant_id = selected.value::uuid)
    ) then raise exception 'SHOOTING_QUALIFIER_NOT_IN_ROUND' using errcode = '22023'; end if;
    update public.shooting_round_entries set qualification_state = 'eliminated', confirmed_rank = null where round_id = v_round_id;
    with chosen as (
      select value::uuid participant_id, ordinality::integer confirmed_rank
      from jsonb_array_elements_text(p_payload->'participantIds') with ordinality
    )
    update public.shooting_round_entries entry set qualification_state = 'qualified', confirmed_rank = chosen.confirmed_rank
    from chosen where entry.round_id = v_round_id and entry.participant_id = chosen.participant_id;
    select id into v_next_round_id from public.shooting_rounds where contest_id = p_contest_id and sequence > v_round.sequence order by sequence limit 1;
    if v_selected_count > 0 and v_next_round_id is null then raise exception 'SHOOTING_NEXT_ROUND_REQUIRED' using errcode = 'P0001'; end if;
    if v_next_round_id is not null then
      insert into public.shooting_round_entries (tournament_id, contest_id, round_id, participant_id, seed_order)
      select v_contest.tournament_id, p_contest_id, v_next_round_id, selected.value::uuid, selected.ordinality::integer
      from jsonb_array_elements_text(p_payload->'participantIds') with ordinality selected
      on conflict (round_id, participant_id) do nothing;
    end if;
    update public.shooting_rounds set status = 'complete', completed_at = coalesce(completed_at, now()) where id = v_round_id;
    update public.shooting_contests set status = case when v_next_round_id is null then 'review' else 'upcoming' end,
      active_round_id = v_next_round_id, current_run_id = null where id = p_contest_id;
    v_action := 'qualifiers_confirmed';

  elsif p_command_type = 'reopen_round' then
    if v_reason is null or char_length(v_reason) < 8 then raise exception 'SHOOTING_REASON_REQUIRED' using errcode = '22023'; end if;
    v_round_id := (p_payload->>'roundId')::uuid;
    select * into v_round from public.shooting_rounds where id = v_round_id and contest_id = p_contest_id for update;
    if not found or v_round.status not in ('review', 'complete') then raise exception 'SHOOTING_ROUND_NOT_REOPENABLE' using errcode = 'P0001'; end if;
    if exists (
      select 1 from public.shooting_rounds later join public.shooting_round_entries entry on entry.round_id = later.id
      where later.contest_id = p_contest_id and later.sequence > v_round.sequence
        and exists (select 1 from public.shooting_runs run where run.round_entry_id = entry.id)
    ) then raise exception 'SHOOTING_LATER_ROUND_HAS_RUNS' using errcode = 'P0001'; end if;
    delete from public.shooting_round_entries entry using public.shooting_rounds later
      where entry.round_id = later.id and later.contest_id = p_contest_id and later.sequence > v_round.sequence;
    update public.shooting_round_entries set qualification_state = 'waiting', confirmed_rank = null where round_id = v_round_id;
    update public.shooting_rounds set status = 'active', completed_at = null where id = v_round_id;
    update public.shooting_contests set status = 'live', active_round_id = v_round_id, current_run_id = null, winner_participant_id = null, completed_at = null where id = p_contest_id;
    v_action := 'round_reopened';

  elsif p_command_type in ('finalize_contest', 'correct_winner') then
    if v_reason is null or char_length(v_reason) < 8 then raise exception 'SHOOTING_REASON_REQUIRED' using errcode = '22023'; end if;
    v_participant_id := (p_payload->>'participantId')::uuid;
    if not exists (select 1 from public.shooting_participants where id = v_participant_id and contest_id = p_contest_id and status = 'active') then raise exception 'SHOOTING_WINNER_INVALID' using errcode = '22023'; end if;
    if p_command_type = 'finalize_contest' and v_contest.status not in ('review', 'upcoming') then raise exception 'SHOOTING_CONTEST_NOT_FINALIZABLE' using errcode = 'P0001'; end if;
    if p_command_type = 'correct_winner' and v_contest.status <> 'complete' then raise exception 'SHOOTING_WINNER_NOT_CORRECTABLE' using errcode = 'P0001'; end if;
    update public.shooting_round_entries set qualification_state = case when participant_id = v_participant_id then 'winner' else 'eliminated' end
    where round_id = (select id from public.shooting_rounds where contest_id = p_contest_id order by sequence desc limit 1);
    update public.shooting_contests set status = 'complete', winner_participant_id = v_participant_id, active_round_id = null, current_run_id = null, completed_at = coalesce(completed_at, now()) where id = p_contest_id;
    v_action := case when p_command_type = 'finalize_contest' then 'contest_finalized' else 'winner_corrected' end;

  else
    raise exception 'SHOOTING_COMMAND_UNSUPPORTED' using errcode = '22023';
  end if;

  update public.shooting_contests set version = v_contest.version + 1 where id = p_contest_id returning * into v_contest;
  v_after := jsonb_build_object(
    'revision', v_contest.version, 'status', v_contest.status,
    'activeRoundId', v_contest.active_round_id, 'currentRunId', v_contest.current_run_id,
    'winnerParticipantId', v_contest.winner_participant_id
  );
  insert into public.shooting_audit_events (
    tournament_id, contest_id, round_id, run_id, participant_id, actor_id, actor_role,
    action, reason, before_state, after_state, delta
  ) values (
    v_contest.tournament_id, p_contest_id, v_round_id, v_run_id, v_participant_id, v_actor, v_role,
    v_action, v_reason, v_before, v_after, p_payload
  );
  v_result := jsonb_build_object('contestId', p_contest_id, 'revision', v_contest.version, 'commandType', p_command_type);
  insert into public.shooting_command_receipts (
    tournament_id, contest_id, actor_id, idempotency_key, command_type, expected_revision, result_revision, payload, result
  ) values (
    v_contest.tournament_id, p_contest_id, v_actor, p_idempotency_key, p_command_type, p_expected_revision, v_contest.version, p_payload, v_result
  );
  return v_result;
end;
$$;

revoke all on function public.shooting_scoring_config_is_valid(text, jsonb) from public, anon, authenticated;
revoke all on function public.calculate_shooting_detailed_score(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.shooting_contest_public_payload(uuid) from public, anon, authenticated;
revoke all on function public.shooting_staff_role(uuid) from public, anon, authenticated;

revoke all on function public.get_shooting_public_feed(text) from public;
grant execute on function public.get_shooting_public_feed(text) to anon, authenticated;

revoke all on function public.get_shooting_admin_dashboard(uuid) from public, anon;
revoke all on function public.execute_shooting_command(uuid, text, integer, uuid, jsonb) from public, anon;
grant execute on function public.get_shooting_admin_dashboard(uuid) to authenticated;
grant execute on function public.execute_shooting_command(uuid, text, integer, uuid, jsonb) to authenticated;
