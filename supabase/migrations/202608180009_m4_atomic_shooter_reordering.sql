-- M4: swap-safe shooter ordering for the pre-contest Director workflow.

create or replace function public.reorder_shooting_participant(
  p_contest_id uuid,
  p_participant_id uuid,
  p_new_order integer,
  p_expected_revision integer,
  p_idempotency_key uuid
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
  v_participant public.shooting_participants%rowtype;
  v_displaced public.shooting_participants%rowtype;
  v_existing public.shooting_command_receipts%rowtype;
  v_participant_count integer;
  v_temporary_order integer;
  v_payload jsonb := jsonb_build_object('participantId', p_participant_id, 'sortOrder', p_new_order);
  v_before jsonb;
  v_after jsonb;
  v_result jsonb;
begin
  if v_actor is null then raise exception 'SHOOTING_AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_new_order < 1 or p_expected_revision < 1 then
    raise exception 'SHOOTING_ORDER_INVALID' using errcode = '22023';
  end if;

  select * into v_existing
  from public.shooting_command_receipts
  where actor_id = v_actor and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.contest_id <> p_contest_id
       or v_existing.command_type <> 'reorder_participant'
       or v_existing.expected_revision <> p_expected_revision
       or v_existing.payload <> v_payload then
      raise exception 'SHOOTING_IDEMPOTENCY_CONFLICT' using errcode = 'PT409';
    end if;
    return v_existing.result;
  end if;

  select * into v_contest
  from public.shooting_contests
  where id = p_contest_id
  for update;
  if not found then raise exception 'SHOOTING_CONTEST_NOT_FOUND' using errcode = 'P0002'; end if;

  v_role := public.shooting_staff_role(v_contest.tournament_id);
  if v_role <> 'director' then raise exception 'SHOOTING_DIRECTOR_REQUIRED' using errcode = '42501'; end if;
  if v_contest.version <> p_expected_revision then
    raise exception 'SHOOTING_REVISION_CONFLICT' using errcode = 'PT409', detail = 'REVISION_CONFLICT';
  end if;
  if v_contest.started_at is not null then
    raise exception 'SHOOTING_PARTICIPANTS_LOCKED' using errcode = 'P0001';
  end if;

  select * into v_participant
  from public.shooting_participants
  where id = p_participant_id and contest_id = p_contest_id
  for update;
  if not found then raise exception 'SHOOTING_PARTICIPANT_NOT_FOUND' using errcode = 'P0002'; end if;

  select count(*), coalesce(max(sort_order), 0) + 1
  into v_participant_count, v_temporary_order
  from public.shooting_participants
  where contest_id = p_contest_id;
  if p_new_order > v_participant_count then
    raise exception 'SHOOTING_ORDER_INVALID' using errcode = '22023';
  end if;

  v_before := jsonb_build_object(
    'revision', v_contest.version,
    'participantId', v_participant.id,
    'sortOrder', v_participant.sort_order
  );

  if p_new_order <> v_participant.sort_order then
    select * into v_displaced
    from public.shooting_participants
    where contest_id = p_contest_id and sort_order = p_new_order
    for update;

    if found then
      update public.shooting_participants set sort_order = v_temporary_order where id = v_displaced.id;
    end if;
    update public.shooting_participants set sort_order = p_new_order where id = v_participant.id;
    if v_displaced.id is not null then
      update public.shooting_participants set sort_order = v_participant.sort_order where id = v_displaced.id;
    end if;
  end if;

  update public.shooting_contests
  set version = v_contest.version + 1
  where id = p_contest_id
  returning * into v_contest;

  v_after := jsonb_build_object(
    'revision', v_contest.version,
    'participantId', v_participant.id,
    'sortOrder', p_new_order,
    'displacedParticipantId', v_displaced.id
  );
  insert into public.shooting_audit_events (
    tournament_id, contest_id, participant_id, actor_id, actor_role,
    action, before_state, after_state, delta
  ) values (
    v_contest.tournament_id, p_contest_id, v_participant.id, v_actor, v_role,
    'participant_reordered', v_before, v_after, v_payload
  );

  v_result := jsonb_build_object(
    'contestId', p_contest_id,
    'revision', v_contest.version,
    'commandType', 'reorder_participant'
  );
  insert into public.shooting_command_receipts (
    tournament_id, contest_id, actor_id, idempotency_key, command_type,
    expected_revision, result_revision, payload, result
  ) values (
    v_contest.tournament_id, p_contest_id, v_actor, p_idempotency_key, 'reorder_participant',
    p_expected_revision, v_contest.version, v_payload, v_result
  );
  return v_result;
end;
$$;

revoke all on function public.reorder_shooting_participant(uuid, uuid, integer, integer, uuid) from public, anon;
grant execute on function public.reorder_shooting_participant(uuid, uuid, integer, integer, uuid) to authenticated;
