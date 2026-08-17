-- MOVIFEST 2K26 M2B authoritative live scoring.
-- All official match mutations cross execute_match_command; browsers never write score rows directly.

create table public.match_command_receipts (
  idempotency_key uuid primary key,
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  match_id uuid not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  command_type text not null check (command_type in (
    'start', 'add_points', 'add_foul', 'remove_foul', 'pause', 'resume',
    'enter_overtime', 'finalize', 'undo', 'director_score_correction',
    'director_foul_correction', 'director_state_correction'
  )),
  expected_revision integer not null check (expected_revision > 0),
  result_revision integer not null check (result_revision > 0),
  team_id uuid,
  amount integer,
  target_status text,
  reason text,
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (match_id, tournament_id) references public.matches(id, tournament_id) on delete cascade,
  foreign key (team_id, tournament_id) references public.teams(id, tournament_id)
);

create table public.match_audit_events (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  match_id uuid not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  command_id uuid not null unique references public.match_command_receipts(idempotency_key) deferrable initially deferred,
  action_type text not null,
  revision integer not null check (revision > 0),
  reason text,
  before_state jsonb not null check (jsonb_typeof(before_state) = 'object'),
  after_state jsonb not null check (jsonb_typeof(after_state) = 'object'),
  delta jsonb not null default '{}'::jsonb check (jsonb_typeof(delta) = 'object'),
  reverses_event_id uuid references public.match_audit_events(id) on delete restrict,
  is_reversible boolean not null default false,
  created_at timestamptz not null default now(),
  unique (match_id, revision),
  foreign key (match_id, tournament_id) references public.matches(id, tournament_id) on delete cascade
);

create index match_command_receipts_match_created_idx
  on public.match_command_receipts (match_id, created_at desc);
create index match_audit_events_match_revision_idx
  on public.match_audit_events (match_id, revision desc);
create index match_audit_events_actor_created_idx
  on public.match_audit_events (actor_id, created_at desc);

alter table public.match_command_receipts enable row level security;
alter table public.match_audit_events enable row level security;

-- Receipts are deliberately server-internal. Staff can inspect the human-facing audit trail only.
create policy match_audit_events_staff_read on public.match_audit_events
  for select to authenticated
  using (public.is_tournament_staff(tournament_id, array['director', 'scorekeeper']));

grant select on public.match_audit_events to authenticated;
revoke all on public.match_command_receipts from anon, authenticated;
revoke insert, update, delete on public.matches, public.match_participants from authenticated;
drop policy if exists matches_director_write on public.matches;
drop policy if exists match_participants_director_write on public.match_participants;

create policy matches_scoring_staff_read on public.matches
  for select to authenticated
  using (public.is_tournament_staff(tournament_id, array['director', 'scorekeeper']));
create policy match_participants_scoring_staff_read on public.match_participants
  for select to authenticated
  using (public.is_tournament_staff(tournament_id, array['director', 'scorekeeper']));

create or replace function public.match_scoring_state(target_match_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  match_state jsonb;
  participant_state jsonb;
begin
  select to_jsonb(match_row) into match_state
  from public.matches match_row
  where match_row.id = target_match_id;

  select coalesce(jsonb_agg(to_jsonb(participant_row) order by participant_row.side), '[]'::jsonb)
    into participant_state
  from public.match_participants participant_row
  where participant_row.match_id = target_match_id;

  return jsonb_build_object('match', match_state, 'participants', participant_state);
end;
$$;

revoke all on function public.match_scoring_state(uuid) from public, anon, authenticated;

create or replace function public.execute_match_command(
  p_match_id uuid,
  p_command_type text,
  p_expected_revision integer,
  p_idempotency_key uuid,
  p_team_id uuid default null,
  p_amount integer default null,
  p_target_status text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_role text;
  v_match public.matches%rowtype;
  v_home public.match_participants%rowtype;
  v_away public.match_participants%rowtype;
  v_participant public.match_participants%rowtype;
  v_receipt public.match_command_receipts%rowtype;
  v_latest_event public.match_audit_events%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_delta jsonb := '{}'::jsonb;
  v_result jsonb;
  v_now timestamptz := statement_timestamp();
  v_remaining integer;
  v_new_revision integer;
  v_audit_id uuid := gen_random_uuid();
  v_is_reversible boolean := false;
  v_winner_id uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_actor_id is null then
    raise exception 'AUTH_REQUIRED: Sign in before changing a match.' using errcode = '42501';
  end if;

  if p_expected_revision is null or p_expected_revision < 1 then
    raise exception 'INVALID_COMMAND: expected_revision must be positive.' using errcode = '22023';
  end if;

  if p_idempotency_key is null then
    raise exception 'INVALID_COMMAND: idempotency_key is required.' using errcode = '22023';
  end if;

  select * into v_match
  from public.matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'MATCH_NOT_FOUND: The requested match does not exist.' using errcode = 'P0002';
  end if;

  select membership.role into v_role
  from public.tournament_memberships membership
  where membership.tournament_id = v_match.tournament_id
    and membership.profile_id = v_actor_id
    and membership.is_active
    and membership.role in ('director', 'scorekeeper')
  order by case membership.role when 'director' then 0 else 1 end
  limit 1;

  if v_role is null then
    raise exception 'ROLE_FORBIDDEN: An active operator or director role is required.' using errcode = '42501';
  end if;

  select receipt.* into v_receipt
  from public.match_command_receipts receipt
  where receipt.idempotency_key = p_idempotency_key;

  if found then
    if v_receipt.actor_id is distinct from v_actor_id
      or v_receipt.match_id is distinct from p_match_id
      or v_receipt.command_type is distinct from p_command_type
      or v_receipt.expected_revision is distinct from p_expected_revision
      or v_receipt.team_id is distinct from p_team_id
      or v_receipt.amount is distinct from p_amount
      or v_receipt.target_status is distinct from p_target_status
      or v_receipt.reason is distinct from v_reason then
      raise exception 'IDEMPOTENCY_MISMATCH: This command key was already used for different input.' using errcode = '22023';
    end if;

    return v_receipt.result || jsonb_build_object('replayed', true);
  end if;

  if v_match.version <> p_expected_revision then
    raise exception 'REVISION_CONFLICT: expected %, current %.', p_expected_revision, v_match.version using errcode = '40001';
  end if;

  if p_command_type is null or p_command_type not in (
    'start', 'add_points', 'add_foul', 'remove_foul', 'pause', 'resume',
    'enter_overtime', 'finalize', 'undo', 'director_score_correction',
    'director_foul_correction', 'director_state_correction'
  ) then
    raise exception 'INVALID_COMMAND: Unsupported command type.' using errcode = '22023';
  end if;

  if p_command_type like 'director_%' and v_role <> 'director' then
    raise exception 'DIRECTOR_REQUIRED: Corrections require director authority.' using errcode = '42501';
  end if;

  if p_command_type like 'director_%' and (v_reason is null or char_length(v_reason) not between 8 and 500) then
    raise exception 'CORRECTION_REASON_REQUIRED: Enter a reason between 8 and 500 characters.' using errcode = '22023';
  end if;

  select * into strict v_home
  from public.match_participants
  where match_id = p_match_id and side = 'home';

  select * into strict v_away
  from public.match_participants
  where match_id = p_match_id and side = 'away';

  v_remaining := v_match.remaining_seconds;
  if v_match.status = 'live' and v_match.clock_updated_at is not null then
    v_remaining := greatest(
      0,
      v_match.remaining_seconds - greatest(0, floor(extract(epoch from (v_now - v_match.clock_updated_at)))::integer)
    );
  end if;

  v_before := public.match_scoring_state(p_match_id);
  v_new_revision := v_match.version + 1;

  case
    when p_command_type = 'start' then
      if v_match.status not in ('scheduled', 'ready') then
        raise exception 'INVALID_STATE: Only a scheduled or ready match can start.' using errcode = '22023';
      end if;

      update public.matches set
        status = 'live',
        started_at = coalesce(started_at, v_now),
        clock_updated_at = v_now,
        paused_at = null,
        ended_at = null,
        winner_team_id = null,
        last_play = 'Palla in gioco',
        version = v_new_revision
      where id = p_match_id;

    when p_command_type = 'add_points' then
      if v_match.status not in ('live', 'overtime') then
        raise exception 'INVALID_STATE: Points can be added only during live play or overtime.' using errcode = '22023';
      end if;
      if p_amount not in (1, 2) then
        raise exception 'INVALID_COMMAND: A scoring action must add 1 or 2 points.' using errcode = '22023';
      end if;

      select * into v_participant
      from public.match_participants
      where match_id = p_match_id and team_id = p_team_id;
      if not found then
        raise exception 'INVALID_TEAM: The selected team is not in this match.' using errcode = '22023';
      end if;

      update public.match_participants set
        score = score + p_amount,
        overtime_points = overtime_points + case when v_match.status = 'overtime' then p_amount else 0 end
      where id = v_participant.id;

      update public.matches set
        remaining_seconds = v_remaining,
        clock_updated_at = case when status = 'live' then v_now else clock_updated_at end,
        last_play = case when p_amount = 2 then '+2 punti' else '+1 punto' end,
        version = v_new_revision
      where id = p_match_id;

      v_delta := jsonb_build_object(
        'participant_id', v_participant.id,
        'score_delta', p_amount,
        'overtime_delta', case when v_match.status = 'overtime' then p_amount else 0 end
      );
      v_is_reversible := true;

    when p_command_type in ('add_foul', 'remove_foul') then
      if v_match.status not in ('live', 'paused', 'overtime') then
        raise exception 'INVALID_STATE: Fouls can change only after a match has started.' using errcode = '22023';
      end if;

      select * into v_participant
      from public.match_participants
      where match_id = p_match_id and team_id = p_team_id;
      if not found then
        raise exception 'INVALID_TEAM: The selected team is not in this match.' using errcode = '22023';
      end if;
      if p_command_type = 'remove_foul' and v_participant.team_fouls = 0 then
        raise exception 'INVALID_COMMAND: Fouls cannot fall below zero.' using errcode = '22023';
      end if;

      update public.match_participants set
        team_fouls = team_fouls + case when p_command_type = 'add_foul' then 1 else -1 end
      where id = v_participant.id;

      update public.matches set
        remaining_seconds = v_remaining,
        clock_updated_at = case when status = 'live' then v_now else clock_updated_at end,
        last_play = case when p_command_type = 'add_foul' then 'Fallo di squadra' else 'Fallo corretto' end,
        version = v_new_revision
      where id = p_match_id;

      v_delta := jsonb_build_object(
        'participant_id', v_participant.id,
        'foul_delta', case when p_command_type = 'add_foul' then 1 else -1 end
      );
      v_is_reversible := true;

    when p_command_type = 'pause' then
      if v_match.status <> 'live' then
        raise exception 'INVALID_STATE: Only a live regulation clock can be paused.' using errcode = '22023';
      end if;

      update public.matches set
        status = 'paused',
        remaining_seconds = v_remaining,
        clock_updated_at = v_now,
        paused_at = v_now,
        last_play = 'Cronometro fermo',
        version = v_new_revision
      where id = p_match_id;

    when p_command_type = 'resume' then
      if v_match.status <> 'paused' then
        raise exception 'INVALID_STATE: Only a paused match can resume.' using errcode = '22023';
      end if;
      if v_match.remaining_seconds = 0 then
        raise exception 'INVALID_STATE: Regulation time has expired.' using errcode = '22023';
      end if;

      update public.matches set
        status = 'live',
        clock_updated_at = v_now,
        paused_at = null,
        last_play = 'Cronometro attivo',
        version = v_new_revision
      where id = p_match_id;

    when p_command_type = 'enter_overtime' then
      if v_match.status not in ('live', 'paused') or v_remaining <> 0 then
        raise exception 'INVALID_STATE: Overtime requires an expired regulation clock.' using errcode = '22023';
      end if;
      if v_home.score <> v_away.score then
        raise exception 'INVALID_STATE: Overtime requires a tied score.' using errcode = '22023';
      end if;

      update public.matches set
        status = 'overtime',
        remaining_seconds = 0,
        clock_updated_at = v_now,
        paused_at = null,
        overtime_started_at = coalesce(overtime_started_at, v_now),
        last_play = 'Overtime · primi a +2',
        version = v_new_revision
      where id = p_match_id;

    when p_command_type = 'finalize' then
      if v_match.status not in ('live', 'paused', 'overtime') then
        raise exception 'INVALID_STATE: Only an active match can be finalized.' using errcode = '22023';
      end if;
      if v_home.score = v_away.score then
        raise exception 'INVALID_STATE: A tied match cannot be finalized.' using errcode = '22023';
      end if;

      if v_match.status = 'overtime' then
        if greatest(v_home.overtime_points, v_away.overtime_points) < 2 then
          raise exception 'INVALID_STATE: Overtime ends when a team scores 2 points.' using errcode = '22023';
        end if;
      elsif greatest(v_home.score, v_away.score) < v_match.target_score and v_remaining > 0 then
        raise exception 'INVALID_STATE: Regulation has not reached 21 and time remains.' using errcode = '22023';
      end if;

      v_winner_id := case when v_home.score > v_away.score then v_home.team_id else v_away.team_id end;
      update public.matches set
        status = 'finished',
        remaining_seconds = v_remaining,
        clock_updated_at = v_now,
        paused_at = null,
        ended_at = v_now,
        winner_team_id = v_winner_id,
        last_play = 'Risultato ufficiale',
        version = v_new_revision
      where id = p_match_id;

    when p_command_type = 'undo' then
      select event.* into v_latest_event
      from public.match_audit_events event
      where event.match_id = p_match_id
      order by event.revision desc
      limit 1;

      if not found or not v_latest_event.is_reversible then
        raise exception 'UNDO_UNAVAILABLE: The latest action cannot be undone safely.' using errcode = '22023';
      end if;
      if v_role <> 'director' and v_latest_event.actor_id <> v_actor_id then
        raise exception 'UNDO_FORBIDDEN: Operators can undo only their own latest action.' using errcode = '42501';
      end if;

      if v_latest_event.delta ? 'score_delta' then
        update public.match_participants set
          score = score - (v_latest_event.delta ->> 'score_delta')::integer,
          overtime_points = overtime_points - (v_latest_event.delta ->> 'overtime_delta')::integer
        where id = (v_latest_event.delta ->> 'participant_id')::uuid
          and score >= (v_latest_event.delta ->> 'score_delta')::integer
          and overtime_points >= (v_latest_event.delta ->> 'overtime_delta')::integer;
      elsif v_latest_event.delta ? 'foul_delta' then
        update public.match_participants set
          team_fouls = team_fouls - (v_latest_event.delta ->> 'foul_delta')::integer
        where id = (v_latest_event.delta ->> 'participant_id')::uuid
          and team_fouls - (v_latest_event.delta ->> 'foul_delta')::integer >= 0;
      else
        raise exception 'UNDO_UNAVAILABLE: The latest action has no reversible scoring delta.' using errcode = '22023';
      end if;

      if not found then
        raise exception 'UNDO_UNAVAILABLE: The original value can no longer be restored safely.' using errcode = '22023';
      end if;

      update public.matches set
        remaining_seconds = v_remaining,
        clock_updated_at = case when status = 'live' then v_now else clock_updated_at end,
        last_play = 'Ultima azione annullata',
        version = v_new_revision
      where id = p_match_id;
      v_delta := jsonb_build_object('reversed_event_id', v_latest_event.id);

    when p_command_type = 'director_score_correction' then
      if p_amount is null or p_amount < 0 then
        raise exception 'INVALID_COMMAND: Corrected score must be zero or greater.' using errcode = '22023';
      end if;
      select * into v_participant from public.match_participants
      where match_id = p_match_id and team_id = p_team_id;
      if not found then
        raise exception 'INVALID_TEAM: The selected team is not in this match.' using errcode = '22023';
      end if;

      update public.match_participants set score = p_amount where id = v_participant.id;
      update public.matches set
        remaining_seconds = v_remaining,
        clock_updated_at = case when status = 'live' then v_now else clock_updated_at end,
        last_play = 'Correzione direttore',
        version = v_new_revision
      where id = p_match_id;
      v_delta := jsonb_build_object('participant_id', v_participant.id, 'from_score', v_participant.score, 'to_score', p_amount);

    when p_command_type = 'director_foul_correction' then
      if p_amount is null or p_amount < 0 then
        raise exception 'INVALID_COMMAND: Corrected fouls must be zero or greater.' using errcode = '22023';
      end if;
      select * into v_participant from public.match_participants
      where match_id = p_match_id and team_id = p_team_id;
      if not found then
        raise exception 'INVALID_TEAM: The selected team is not in this match.' using errcode = '22023';
      end if;

      update public.match_participants set team_fouls = p_amount where id = v_participant.id;
      update public.matches set
        remaining_seconds = v_remaining,
        clock_updated_at = case when status = 'live' then v_now else clock_updated_at end,
        last_play = 'Correzione direttore',
        version = v_new_revision
      where id = p_match_id;
      v_delta := jsonb_build_object('participant_id', v_participant.id, 'from_fouls', v_participant.team_fouls, 'to_fouls', p_amount);

    when p_command_type = 'director_state_correction' then
      if p_target_status is null or p_target_status not in ('scheduled', 'ready', 'live', 'paused', 'overtime', 'finished') then
        raise exception 'INVALID_COMMAND: Unsupported corrected state.' using errcode = '22023';
      end if;
      if p_target_status = 'finished' then
        if p_team_id is null or p_team_id not in (v_home.team_id, v_away.team_id) then
          raise exception 'INVALID_TEAM: A finished correction requires a participating winner.' using errcode = '22023';
        end if;
        v_winner_id := p_team_id;
      end if;

      update public.matches set
        status = p_target_status,
        started_at = case
          when p_target_status in ('live', 'paused', 'overtime', 'finished') then coalesce(started_at, v_now)
          else null
        end,
        remaining_seconds = case when p_target_status = 'overtime' then 0 else v_remaining end,
        clock_updated_at = case when p_target_status in ('live', 'paused', 'overtime') then v_now else clock_updated_at end,
        paused_at = case when p_target_status = 'paused' then v_now else null end,
        overtime_started_at = case when p_target_status = 'overtime' then coalesce(overtime_started_at, v_now) else overtime_started_at end,
        ended_at = case when p_target_status = 'finished' then v_now else null end,
        winner_team_id = case when p_target_status = 'finished' then v_winner_id else null end,
        last_play = 'Stato corretto dal direttore',
        version = v_new_revision
      where id = p_match_id;
      v_delta := jsonb_build_object('from_status', v_match.status, 'to_status', p_target_status);
  end case;

  v_after := public.match_scoring_state(p_match_id);
  v_result := jsonb_build_object(
    'ok', true,
    'replayed', false,
    'match_id', p_match_id,
    'command', p_command_type,
    'revision', v_new_revision,
    'audit_id', v_audit_id,
    'state', v_after
  );

  insert into public.match_command_receipts (
    idempotency_key, tournament_id, match_id, actor_id, command_type,
    expected_revision, result_revision, team_id, amount, target_status, reason, result
  ) values (
    p_idempotency_key, v_match.tournament_id, p_match_id, v_actor_id, p_command_type,
    p_expected_revision, v_new_revision, p_team_id, p_amount, p_target_status, v_reason, v_result
  );

  insert into public.match_audit_events (
    id, tournament_id, match_id, actor_id, command_id, action_type, revision,
    reason, before_state, after_state, delta, reverses_event_id, is_reversible
  ) values (
    v_audit_id, v_match.tournament_id, p_match_id, v_actor_id, p_idempotency_key,
    p_command_type, v_new_revision, v_reason, v_before, v_after, v_delta,
    case when p_command_type = 'undo' then v_latest_event.id else null end,
    v_is_reversible
  );

  return v_result;
exception
  when no_data_found then
    raise exception 'MATCH_INTEGRITY: A match must have exactly one home and one away participant.' using errcode = '23514';
end;
$$;

revoke all on function public.execute_match_command(uuid, text, integer, uuid, uuid, integer, text, text) from public, anon;
grant execute on function public.execute_match_command(uuid, text, integer, uuid, uuid, integer, text, text) to authenticated;
