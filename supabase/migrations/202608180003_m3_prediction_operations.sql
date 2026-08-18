-- MOVIFEST 2K26 M3: secure access-code claims, authoritative picks,
-- automatic scoring, public leaderboard, and Director recovery operations.

create or replace function public.normalize_player_access_code(raw_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(upper(trim(coalesce(raw_code, ''))), '[^A-Z0-9]', '', 'g');
$$;

create or replace function public.prediction_sha256(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(value, 'sha256'), 'hex');
$$;

create or replace function public.generate_player_access_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  random_hex text := upper(encode(extensions.gen_random_bytes(6), 'hex'));
begin
  return 'M26-' || substr(random_hex, 1, 4) || '-' || substr(random_hex, 5, 4) || '-' || substr(random_hex, 9, 4);
end;
$$;

create or replace function public.assert_prediction_director(target_tournament_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.tournament_memberships membership
    where membership.tournament_id = target_tournament_id
      and membership.profile_id = auth.uid()
      and membership.role = 'director'
      and membership.is_active
  ) then
    raise exception 'DIRECTOR_REQUIRED: Prediction administration requires active director authority.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.resolve_player_prediction_session(raw_token text, touch_session boolean default false)
returns table (session_id uuid, tournament_id uuid, player_id uuid, expires_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  token_digest text;
begin
  if raw_token is null or raw_token !~ '^[0-9a-f]{64}$' then
    return;
  end if;

  token_digest := public.prediction_sha256(raw_token);

  if touch_session then
    return query
      update public.player_prediction_sessions session_row
      set last_seen_at = statement_timestamp()
      where session_row.token_hash = token_digest
        and session_row.revoked_at is null
        and session_row.expires_at > statement_timestamp()
      returning session_row.id, session_row.tournament_id, session_row.player_id, session_row.expires_at;
  else
    return query
      select session_row.id, session_row.tournament_id, session_row.player_id, session_row.expires_at
      from public.player_prediction_sessions session_row
      where session_row.token_hash = token_digest
        and session_row.revoked_at is null
        and session_row.expires_at > statement_timestamp()
      limit 1;
  end if;
end;
$$;

create or replace function public.prediction_leaderboard_stats(target_tournament_id uuid)
returns table (
  player_id uuid,
  display_name text,
  team_name text,
  team_short_name text,
  correct_predictions integer,
  total_predictions integer,
  score integer,
  current_streak integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with valid_picks as (
    select prediction.*
    from public.predictions prediction
    join public.prediction_matches prediction_match
      on prediction_match.match_id = prediction.match_id
    join public.matches match_row
      on match_row.id = prediction.match_id
    where prediction.tournament_id = target_tournament_id
      and prediction.invalidated_at is null
      and prediction_match.cancelled_at is null
      and match_row.status <> 'cancelled'
  ), aggregates as (
    select
      valid_pick.player_id,
      count(*)::integer as total_predictions,
      count(*) filter (where valid_pick.is_correct is true)::integer as correct_predictions,
      coalesce(sum(valid_pick.points_awarded), 0)::integer as score
    from valid_picks valid_pick
    group by valid_pick.player_id
  ), resolved_order as (
    select
      valid_pick.player_id,
      valid_pick.is_correct,
      row_number() over (
        partition by valid_pick.player_id
        order by match_row.scheduled_at desc, valid_pick.match_id desc
      ) as outcome_order
    from valid_picks valid_pick
    join public.matches match_row on match_row.id = valid_pick.match_id
    where valid_pick.resolved_at is not null
  ), streaks as (
    select
      outcome.player_id,
      count(*) filter (
        where outcome.is_correct is true
          and not exists (
            select 1
            from resolved_order newer_wrong
            where newer_wrong.player_id = outcome.player_id
              and newer_wrong.outcome_order < outcome.outcome_order
              and newer_wrong.is_correct is false
          )
      )::integer as current_streak
    from resolved_order outcome
    group by outcome.player_id
  )
  select
    player.id,
    player.display_name,
    team.name,
    team.short_name,
    aggregate.correct_predictions,
    aggregate.total_predictions,
    aggregate.score,
    coalesce(streak.current_streak, 0)::integer
  from aggregates aggregate
  join public.players player
    on player.id = aggregate.player_id and player.tournament_id = target_tournament_id
  join public.team_roster_entries roster
    on roster.player_id = player.id
    and roster.tournament_id = target_tournament_id
    and roster.status = 'approved'
    and roster.role <> 'coach'
  join public.teams team on team.id = roster.team_id
  left join streaks streak on streak.player_id = player.id;
$$;

create or replace function public.prediction_public_payload(target_tournament_id uuid, current_player_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  settings_row public.prediction_settings%rowtype;
  match_payload jsonb;
  leaderboard_payload jsonb;
begin
  select * into settings_row
  from public.prediction_settings settings
  where settings.tournament_id = target_tournament_id;

  if not found then
    return jsonb_build_object(
      'settings', jsonb_build_object('isEnabled', false, 'correctPickPoints', 1, 'prizeCopy', 'Prize details coming soon.'),
      'matches', '[]'::jsonb,
      'leaderboard', '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'matchId', match_row.id,
      'availability', case
        when prediction_match.cancelled_at is not null or match_row.status = 'cancelled' then 'cancelled'
        when settings_row.is_enabled and prediction_match.is_enabled and match_row.status in ('scheduled', 'ready') then 'open'
        else 'locked'
      end
    ) order by match_row.scheduled_at, match_row.id
  ), '[]'::jsonb)
  into match_payload
  from public.prediction_matches prediction_match
  join public.matches match_row on match_row.id = prediction_match.match_id
  where prediction_match.tournament_id = target_tournament_id
    and match_row.is_published;

  with ranked as (
    select
      row_number() over (
        order by stats.score desc, stats.correct_predictions desc,
          stats.total_predictions desc, lower(stats.display_name), stats.player_id
      )::integer as rank,
      stats.*
    from public.prediction_leaderboard_stats(target_tournament_id) stats
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'rank', ranked.rank,
      'displayName', ranked.display_name,
      'teamName', ranked.team_name,
      'teamShortName', ranked.team_short_name,
      'correctPredictions', ranked.correct_predictions,
      'totalPredictions', ranked.total_predictions,
      'score', ranked.score,
      'currentStreak', ranked.current_streak,
      'isCurrentPlayer', ranked.player_id = current_player_id
    ) order by ranked.rank
  ), '[]'::jsonb)
  into leaderboard_payload
  from ranked;

  return jsonb_build_object(
    'settings', jsonb_build_object(
      'isEnabled', settings_row.is_enabled,
      'correctPickPoints', settings_row.correct_pick_points,
      'prizeCopy', settings_row.prize_copy
    ),
    'matches', match_payload,
    'leaderboard', leaderboard_payload
  );
end;
$$;

create or replace function public.get_prediction_public_feed(tournament_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_tournament_id uuid;
begin
  select tournament.id into target_tournament_id
  from public.tournaments tournament
  where tournament.slug = tournament_slug
    and tournament.is_published;

  if target_tournament_id is null then
    raise exception 'TOURNAMENT_NOT_FOUND: Published tournament is unavailable.' using errcode = 'PT404';
  end if;

  return public.prediction_public_payload(target_tournament_id, null);
end;
$$;

create or replace function public.claim_player_prediction_access(
  tournament_slug text,
  access_code text,
  existing_session_token text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  normalized_code text := public.normalize_player_access_code(access_code);
  lookup_digest text;
  credential_row public.player_access_credentials%rowtype;
  existing_session record;
  raw_session_token text;
  session_expiry timestamptz;
  player_name text;
  player_team_name text;
  player_team_short_name text;
begin
  if char_length(normalized_code) <> 15 or normalized_code !~ '^M26[A-F0-9]{12}$' then
    raise exception 'ACCESS_CODE_INVALID: Check the MOVIFEST player code and try again.' using errcode = 'PT401';
  end if;

  lookup_digest := public.prediction_sha256(normalized_code);

  select credential.* into credential_row
  from public.player_access_credentials credential
  join public.tournaments tournament on tournament.id = credential.tournament_id
  join public.players player on player.id = credential.player_id
  where tournament.slug = tournament_slug
    and tournament.is_published
    and credential.code_lookup = lookup_digest
    and credential.is_active
    and credential.invalidated_at is null
    and player.is_published
    and extensions.crypt(normalized_code, credential.code_hash) = credential.code_hash
  for update of credential;

  if not found then
    raise exception 'ACCESS_CODE_INVALID: Check the MOVIFEST player code and try again.' using errcode = 'PT401';
  end if;

  if existing_session_token is not null then
    select * into existing_session
    from public.resolve_player_prediction_session(existing_session_token, false);
    if found and existing_session.player_id <> credential_row.player_id then
      raise exception 'IDENTITY_CONFLICT: Use Not you? before entering another player code.' using errcode = 'PT409';
    end if;
  end if;

  select
    player.display_name,
    team.name,
    team.short_name
  into player_name, player_team_name, player_team_short_name
  from public.players player
  join public.team_roster_entries roster
    on roster.player_id = player.id
    and roster.tournament_id = player.tournament_id
    and roster.status = 'approved'
    and roster.role <> 'coach'
  join public.teams team on team.id = roster.team_id
  where player.id = credential_row.player_id
    and player.tournament_id = credential_row.tournament_id
  limit 1;

  if player_name is null then
    raise exception 'PLAYER_INELIGIBLE: The code is not attached to an approved tournament player.' using errcode = 'PT403';
  end if;

  update public.player_prediction_sessions session_row
  set revoked_at = statement_timestamp()
  where session_row.tournament_id = credential_row.tournament_id
    and session_row.player_id = credential_row.player_id
    and session_row.revoked_at is null;

  raw_session_token := encode(extensions.gen_random_bytes(32), 'hex');
  select greatest(tournament.ends_at + interval '1 day', statement_timestamp() + interval '1 day')
    into session_expiry
  from public.tournaments tournament
  where tournament.id = credential_row.tournament_id;

  insert into public.player_prediction_sessions (
    tournament_id, player_id, credential_id, token_hash, expires_at
  ) values (
    credential_row.tournament_id,
    credential_row.player_id,
    credential_row.id,
    public.prediction_sha256(raw_session_token),
    session_expiry
  );

  return jsonb_build_object(
    'sessionToken', raw_session_token,
    'expiresAt', session_expiry,
    'player', jsonb_build_object(
      'displayName', player_name,
      'teamName', player_team_name,
      'teamShortName', player_team_short_name
    )
  );
end;
$$;

create or replace function public.get_player_prediction_feed(
  tournament_slug text,
  session_token text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target_tournament_id uuid;
  player_session record;
  player_payload jsonb;
  pick_payload jsonb;
  stats_payload jsonb;
  base_payload jsonb;
begin
  select tournament.id into target_tournament_id
  from public.tournaments tournament
  where tournament.slug = tournament_slug
    and tournament.is_published;

  if target_tournament_id is null then
    raise exception 'TOURNAMENT_NOT_FOUND: Published tournament is unavailable.' using errcode = 'PT404';
  end if;

  select * into player_session
  from public.resolve_player_prediction_session(session_token, true)
  where tournament_id = target_tournament_id;

  if not found then
    raise exception 'PLAYER_SESSION_INVALID: Enter your player code again.' using errcode = 'PT401';
  end if;

  select jsonb_build_object(
    'displayName', player.display_name,
    'teamName', team.name,
    'teamShortName', team.short_name
  )
  into player_payload
  from public.players player
  join public.team_roster_entries roster
    on roster.player_id = player.id
    and roster.status = 'approved'
    and roster.role <> 'coach'
  join public.teams team on team.id = roster.team_id
  where player.id = player_session.player_id
    and player.tournament_id = target_tournament_id
  limit 1;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'matchId', prediction.match_id,
      'selectedTeamId', prediction.selected_team_id,
      'status', case
        when prediction.invalidated_at is not null then 'cancelled'
        when prediction_match.cancelled_at is not null or match_row.status = 'cancelled' then 'cancelled'
        when prediction.resolved_at is not null and prediction.is_correct then 'correct'
        when prediction.resolved_at is not null and not prediction.is_correct then 'wrong'
        when settings.is_enabled and prediction_match.is_enabled and match_row.status in ('scheduled', 'ready') then 'open'
        else 'locked'
      end,
      'points', prediction.points_awarded,
      'updatedAt', prediction.updated_at
    ) order by match_row.scheduled_at desc, prediction.match_id desc
  ), '[]'::jsonb)
  into pick_payload
  from public.predictions prediction
  join public.prediction_matches prediction_match on prediction_match.match_id = prediction.match_id
  join public.matches match_row on match_row.id = prediction.match_id
  join public.prediction_settings settings on settings.tournament_id = prediction.tournament_id
  where prediction.tournament_id = target_tournament_id
    and prediction.player_id = player_session.player_id;

  select coalesce(jsonb_build_object(
    'correct', stats.correct_predictions,
    'total', stats.total_predictions,
    'score', stats.score,
    'currentStreak', stats.current_streak
  ), jsonb_build_object('correct', 0, 'total', 0, 'score', 0, 'currentStreak', 0))
  into stats_payload
  from public.prediction_leaderboard_stats(target_tournament_id) stats
  where stats.player_id = player_session.player_id;

  if stats_payload is null then
    stats_payload := jsonb_build_object('correct', 0, 'total', 0, 'score', 0, 'currentStreak', 0);
  end if;

  base_payload := public.prediction_public_payload(target_tournament_id, player_session.player_id);
  return base_payload || jsonb_build_object('player', player_payload, 'picks', pick_payload, 'stats', stats_payload);
end;
$$;

create or replace function public.submit_player_prediction(
  session_token text,
  target_match_id uuid,
  selected_team_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  player_session record;
  prediction_settings_row public.prediction_settings%rowtype;
  match_status text;
  match_tournament_id uuid;
  match_is_published boolean;
  prediction_match_enabled boolean;
  prediction_cancelled_at timestamptz;
  existing_prediction public.predictions%rowtype;
  saved_prediction public.predictions%rowtype;
begin
  select * into player_session
  from public.resolve_player_prediction_session(session_token, true);
  if not found then
    raise exception 'PLAYER_SESSION_INVALID: Enter your player code again.' using errcode = 'PT401';
  end if;

  select * into prediction_settings_row
  from public.prediction_settings settings
  where settings.tournament_id = player_session.tournament_id
  for share;
  if not found or not prediction_settings_row.is_enabled then
    raise exception 'PREDICTIONS_DISABLED: Pick''em is temporarily closed.' using errcode = 'PT409';
  end if;

  select
    match_row.status,
    match_row.tournament_id,
    match_row.is_published,
    prediction_match.is_enabled,
    prediction_match.cancelled_at
  into
    match_status,
    match_tournament_id,
    match_is_published,
    prediction_match_enabled,
    prediction_cancelled_at
  from public.matches match_row
  join public.prediction_matches prediction_match on prediction_match.match_id = match_row.id
  where match_row.id = target_match_id
    and match_row.tournament_id = player_session.tournament_id
  for update of match_row, prediction_match;

  if not found or not match_is_published or not prediction_match_enabled then
    raise exception 'PREDICTION_UNAVAILABLE: This match is not open for Pick''em.' using errcode = 'PT404';
  end if;
  if prediction_cancelled_at is not null or match_status = 'cancelled' then
    raise exception 'PREDICTION_CANCELLED: Picks for this match have been cancelled.' using errcode = 'PT409';
  end if;
  if match_status not in ('scheduled', 'ready') then
    raise exception 'PREDICTION_LOCKED: This match has started and the pick is locked.' using errcode = 'PT409';
  end if;
  if match_tournament_id <> player_session.tournament_id then
    raise exception 'PREDICTION_FORBIDDEN: Cross-tournament picks are not allowed.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.match_participants participant
    where participant.match_id = target_match_id
      and participant.team_id = selected_team_id
  ) then
    raise exception 'INVALID_TEAM: Choose one of the two teams in this match.' using errcode = '22023';
  end if;

  select * into existing_prediction
  from public.predictions prediction
  where prediction.tournament_id = player_session.tournament_id
    and prediction.player_id = player_session.player_id
    and prediction.match_id = target_match_id
  for update;

  if found and existing_prediction.invalidated_at is not null then
    raise exception 'PREDICTION_INVALIDATED: A Director invalidated this pick; it cannot be resubmitted.' using errcode = 'PT409';
  end if;

  insert into public.predictions (tournament_id, player_id, match_id, selected_team_id)
  values (player_session.tournament_id, player_session.player_id, target_match_id, selected_team_id)
  on conflict (tournament_id, player_id, match_id) do update set
    selected_team_id = excluded.selected_team_id,
    updated_at = statement_timestamp()
  returning * into saved_prediction;

  return jsonb_build_object(
    'predictionId', saved_prediction.id,
    'matchId', saved_prediction.match_id,
    'selectedTeamId', saved_prediction.selected_team_id,
    'status', 'open',
    'updatedAt', saved_prediction.updated_at
  );
end;
$$;

create or replace function public.revoke_player_prediction_session(session_token text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if session_token is null or session_token !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  update public.player_prediction_sessions session_row
  set revoked_at = statement_timestamp()
  where session_row.token_hash = public.prediction_sha256(session_token)
    and session_row.revoked_at is null;
  return found;
end;
$$;

create or replace function public.resolve_predictions_for_match(target_match_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  match_row public.matches%rowtype;
  prediction_match_row public.prediction_matches%rowtype;
  correct_points integer;
begin
  select * into match_row from public.matches where id = target_match_id;
  select * into prediction_match_row from public.prediction_matches where match_id = target_match_id;
  if not found or match_row.id is null then
    return;
  end if;

  select settings.correct_pick_points into correct_points
  from public.prediction_settings settings
  where settings.tournament_id = match_row.tournament_id;
  correct_points := coalesce(correct_points, 1);

  if prediction_match_row.cancelled_at is not null or match_row.status = 'cancelled' then
    update public.predictions prediction
    set resolved_at = null, is_correct = null, points_awarded = 0
    where prediction.match_id = target_match_id
      and prediction.invalidated_at is null;
  elsif match_row.status = 'finished' and match_row.winner_team_id is not null then
    update public.predictions prediction
    set
      resolved_at = case
        when prediction.is_correct is distinct from (prediction.selected_team_id = match_row.winner_team_id)
          then statement_timestamp()
        else coalesce(prediction.resolved_at, statement_timestamp())
      end,
      is_correct = prediction.selected_team_id = match_row.winner_team_id,
      points_awarded = case when prediction.selected_team_id = match_row.winner_team_id then correct_points else 0 end
    where prediction.match_id = target_match_id
      and prediction.invalidated_at is null;
  else
    update public.predictions prediction
    set resolved_at = null, is_correct = null, points_awarded = 0
    where prediction.match_id = target_match_id
      and prediction.invalidated_at is null;
  end if;
end;
$$;

create or replace function public.resolve_predictions_after_match_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.resolve_predictions_for_match(new.id);
  return null;
end;
$$;

create trigger matches_resolve_predictions
  after update of status, winner_team_id, version on public.matches
  for each row execute function public.resolve_predictions_after_match_change();

create or replace function public.get_prediction_admin_dashboard(
  target_tournament_id uuid,
  inspected_player_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  settings_payload jsonb;
  participant_payload jsonb;
  match_payload jsonb;
  inspection_payload jsonb;
  audit_payload jsonb;
  participant_count integer;
begin
  perform public.assert_prediction_director(target_tournament_id);

  select jsonb_build_object(
    'isEnabled', settings.is_enabled,
    'correctPickPoints', settings.correct_pick_points,
    'prizeCopy', settings.prize_copy
  ) into settings_payload
  from public.prediction_settings settings
  where settings.tournament_id = target_tournament_id;

  select count(*)::integer into participant_count
  from (
    select session_row.player_id
    from public.player_prediction_sessions session_row
    where session_row.tournament_id = target_tournament_id
    union
    select prediction.player_id
    from public.predictions prediction
    where prediction.tournament_id = target_tournament_id
  ) participating_players;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'playerId', player.id,
      'displayName', player.display_name,
      'teamName', team.name,
      'teamShortName', team.short_name,
      'credentialStatus', case when credential.id is null then 'not_provisioned' else 'active' end,
      'codeHint', credential.code_hint,
      'generation', credential.generation,
      'predictionCount', coalesce(player_stats.total_predictions, 0),
      'score', coalesce(player_stats.score, 0)
    ) order by lower(player.display_name), player.id
  ), '[]'::jsonb)
  into participant_payload
  from public.players player
  join public.team_roster_entries roster
    on roster.player_id = player.id
    and roster.tournament_id = target_tournament_id
    and roster.status = 'approved'
    and roster.role <> 'coach'
  join public.teams team on team.id = roster.team_id
  left join public.player_access_credentials credential
    on credential.player_id = player.id
    and credential.tournament_id = target_tournament_id
    and credential.is_active
  left join public.prediction_leaderboard_stats(target_tournament_id) player_stats
    on player_stats.player_id = player.id
  where player.tournament_id = target_tournament_id
    and player.is_published;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'matchId', match_row.id,
      'roundLabel', match_row.round_label,
      'scheduledAt', match_row.scheduled_at,
      'matchStatus', match_row.status,
      'isEnabled', prediction_match.is_enabled,
      'isCancelled', prediction_match.cancelled_at is not null,
      'cancellationReason', prediction_match.cancellation_reason,
      'predictionCount', (select count(*) from public.predictions prediction where prediction.match_id = match_row.id and prediction.invalidated_at is null)
    ) order by match_row.scheduled_at, match_row.id
  ), '[]'::jsonb)
  into match_payload
  from public.prediction_matches prediction_match
  join public.matches match_row on match_row.id = prediction_match.match_id
  where prediction_match.tournament_id = target_tournament_id;

  if inspected_player_id is not null then
    if not exists (
      select 1 from public.players player
      where player.id = inspected_player_id and player.tournament_id = target_tournament_id
    ) then
      raise exception 'PLAYER_NOT_FOUND: This player does not belong to the tournament.' using errcode = 'PT404';
    end if;

    select jsonb_build_object(
      'playerId', player.id,
      'displayName', player.display_name,
      'picks', coalesce((
        select jsonb_agg(jsonb_build_object(
          'predictionId', prediction.id,
          'matchId', prediction.match_id,
          'selectedTeamId', prediction.selected_team_id,
          'roundLabel', match_row.round_label,
          'status', case
            when prediction.invalidated_at is not null then 'cancelled'
            when prediction_match.cancelled_at is not null or match_row.status = 'cancelled' then 'cancelled'
            when prediction.resolved_at is not null and prediction.is_correct then 'correct'
            when prediction.resolved_at is not null and not prediction.is_correct then 'wrong'
            when settings.is_enabled and prediction_match.is_enabled and match_row.status in ('scheduled', 'ready') then 'open'
            else 'locked'
          end,
          'points', prediction.points_awarded,
          'invalidationReason', prediction.invalidation_reason
        ) order by match_row.scheduled_at desc)
        from public.predictions prediction
        join public.matches match_row on match_row.id = prediction.match_id
        join public.prediction_matches prediction_match on prediction_match.match_id = prediction.match_id
        join public.prediction_settings settings on settings.tournament_id = prediction.tournament_id
        where prediction.player_id = player.id
          and prediction.tournament_id = target_tournament_id
      ), '[]'::jsonb)
    ) into inspection_payload
    from public.players player
    where player.id = inspected_player_id;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', audit.id,
    'action', audit.action_type,
    'actorId', audit.actor_id,
    'playerId', audit.player_id,
    'predictionId', audit.prediction_id,
    'matchId', audit.match_id,
    'reason', audit.reason,
    'createdAt', audit.created_at
  ) order by audit.created_at desc), '[]'::jsonb)
  into audit_payload
  from (
    select *
    from public.prediction_admin_audit_events event
    where event.tournament_id = target_tournament_id
    order by event.created_at desc
    limit 30
  ) audit;

  return jsonb_build_object(
    'settings', coalesce(settings_payload, jsonb_build_object('isEnabled', false, 'correctPickPoints', 1, 'prizeCopy', 'Prize details coming soon.')),
    'participantCount', participant_count,
    'players', participant_payload,
    'matches', match_payload,
    'leaderboard', public.prediction_public_payload(target_tournament_id, null) -> 'leaderboard',
    'inspection', inspection_payload,
    'audit', audit_payload
  );
end;
$$;

create or replace function public.provision_player_access_code(
  target_tournament_id uuid,
  target_player_id uuid,
  reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  new_code text;
  normalized_code text;
  lookup_digest text;
  next_generation integer;
  had_active_credential boolean;
  player_name text;
  team_name text;
begin
  perform public.assert_prediction_director(target_tournament_id);
  if reason is null or char_length(trim(reason)) < 8 then
    raise exception 'REASON_REQUIRED: Access-code provisioning requires a specific reason.' using errcode = '22023';
  end if;

  select player.display_name, team.name
  into player_name, team_name
  from public.players player
  join public.team_roster_entries roster
    on roster.player_id = player.id
    and roster.status = 'approved'
    and roster.role <> 'coach'
  join public.teams team on team.id = roster.team_id
  where player.id = target_player_id
    and player.tournament_id = target_tournament_id
    and player.is_published
  for update of player;
  if not found then
    raise exception 'PLAYER_INELIGIBLE: Only an approved tournament player can receive a code.' using errcode = 'PT404';
  end if;

  select exists (
    select 1 from public.player_access_credentials credential
    where credential.tournament_id = target_tournament_id
      and credential.player_id = target_player_id
      and credential.is_active
  ) into had_active_credential;

  select coalesce(max(credential.generation), 0) + 1 into next_generation
  from public.player_access_credentials credential
  where credential.tournament_id = target_tournament_id
    and credential.player_id = target_player_id;

  update public.player_access_credentials credential
  set is_active = false, invalidated_at = statement_timestamp()
  where credential.tournament_id = target_tournament_id
    and credential.player_id = target_player_id
    and credential.is_active;

  update public.player_prediction_sessions session_row
  set revoked_at = statement_timestamp()
  where session_row.tournament_id = target_tournament_id
    and session_row.player_id = target_player_id
    and session_row.revoked_at is null;

  loop
    new_code := public.generate_player_access_code();
    normalized_code := public.normalize_player_access_code(new_code);
    lookup_digest := public.prediction_sha256(normalized_code);
    exit when not exists (
      select 1 from public.player_access_credentials credential where credential.code_lookup = lookup_digest
    );
  end loop;

  insert into public.player_access_credentials (
    tournament_id, player_id, code_lookup, code_hash, code_hint, generation
  ) values (
    target_tournament_id,
    target_player_id,
    lookup_digest,
    extensions.crypt(normalized_code, extensions.gen_salt('bf', 12)),
    right(normalized_code, 4),
    next_generation
  );

  insert into public.prediction_admin_audit_events (
    tournament_id, actor_id, action_type, player_id, reason, metadata
  ) values (
    target_tournament_id,
    actor,
    case when had_active_credential then 'access_regenerated' else 'access_provisioned' end,
    target_player_id,
    trim(reason),
    jsonb_build_object('generation', next_generation, 'code_hint', right(normalized_code, 4))
  );

  return jsonb_build_object(
    'playerId', target_player_id,
    'displayName', player_name,
    'teamName', team_name,
    'accessCode', new_code,
    'codeHint', right(normalized_code, 4),
    'generation', next_generation
  );
end;
$$;

create or replace function public.update_prediction_settings(
  target_tournament_id uuid,
  enabled boolean,
  prize_copy text,
  reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  previous_settings public.prediction_settings%rowtype;
  saved_settings public.prediction_settings%rowtype;
begin
  perform public.assert_prediction_director(target_tournament_id);
  if prize_copy is null or char_length(trim(prize_copy)) not between 1 and 240 then
    raise exception 'INVALID_PRIZE_COPY: Prize wording must be between 1 and 240 characters.' using errcode = '22023';
  end if;
  if reason is null or char_length(trim(reason)) < 8 then
    raise exception 'REASON_REQUIRED: Settings changes require a specific reason.' using errcode = '22023';
  end if;

  select * into previous_settings from public.prediction_settings settings
  where settings.tournament_id = target_tournament_id
  for update;

  insert into public.prediction_settings (tournament_id, is_enabled, prize_copy, updated_by)
  values (target_tournament_id, enabled, trim(prize_copy), actor)
  on conflict (tournament_id) do update set
    is_enabled = excluded.is_enabled,
    prize_copy = excluded.prize_copy,
    updated_by = excluded.updated_by
  returning * into saved_settings;

  insert into public.prediction_admin_audit_events (
    tournament_id, actor_id, action_type, reason, metadata
  ) values (
    target_tournament_id,
    actor,
    'settings_updated',
    trim(reason),
    jsonb_build_object(
      'from_enabled', previous_settings.is_enabled,
      'to_enabled', saved_settings.is_enabled,
      'prize_copy_changed', previous_settings.prize_copy is distinct from saved_settings.prize_copy
    )
  );

  return jsonb_build_object(
    'isEnabled', saved_settings.is_enabled,
    'correctPickPoints', saved_settings.correct_pick_points,
    'prizeCopy', saved_settings.prize_copy
  );
end;
$$;

create or replace function public.invalidate_player_prediction(
  target_tournament_id uuid,
  target_prediction_id uuid,
  reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  prediction_row public.predictions%rowtype;
begin
  perform public.assert_prediction_director(target_tournament_id);
  if reason is null or char_length(trim(reason)) < 8 then
    raise exception 'REASON_REQUIRED: Prediction invalidation requires a specific reason.' using errcode = '22023';
  end if;

  select * into prediction_row
  from public.predictions prediction
  where prediction.id = target_prediction_id
    and prediction.tournament_id = target_tournament_id
  for update;
  if not found then
    raise exception 'PREDICTION_NOT_FOUND: The prediction is unavailable.' using errcode = 'PT404';
  end if;
  if prediction_row.invalidated_at is not null then
    raise exception 'PREDICTION_INVALIDATED: This prediction is already invalidated.' using errcode = 'PT409';
  end if;

  update public.predictions prediction
  set
    invalidated_at = statement_timestamp(),
    invalidation_reason = trim(reason),
    invalidated_by = actor,
    resolved_at = null,
    is_correct = null,
    points_awarded = 0
  where prediction.id = target_prediction_id;

  insert into public.prediction_admin_audit_events (
    tournament_id, actor_id, action_type, player_id, prediction_id, match_id, reason,
    metadata
  ) values (
    target_tournament_id,
    actor,
    'prediction_invalidated',
    prediction_row.player_id,
    prediction_row.id,
    prediction_row.match_id,
    trim(reason),
    jsonb_build_object('selected_team_id', prediction_row.selected_team_id, 'previous_points', prediction_row.points_awarded)
  );

  return jsonb_build_object('predictionId', prediction_row.id, 'invalidated', true);
end;
$$;

create or replace function public.update_prediction_match(
  target_tournament_id uuid,
  target_match_id uuid,
  enabled boolean,
  cancelled boolean,
  reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  saved_match public.prediction_matches%rowtype;
begin
  perform public.assert_prediction_director(target_tournament_id);
  if reason is null or char_length(trim(reason)) < 8 then
    raise exception 'REASON_REQUIRED: Match prediction changes require a specific reason.' using errcode = '22023';
  end if;

  update public.prediction_matches prediction_match
  set
    is_enabled = enabled,
    cancelled_at = case when cancelled then coalesce(prediction_match.cancelled_at, statement_timestamp()) else null end,
    cancellation_reason = case when cancelled then trim(reason) else null end
  where prediction_match.match_id = target_match_id
    and prediction_match.tournament_id = target_tournament_id
  returning * into saved_match;
  if not found then
    raise exception 'PREDICTION_MATCH_NOT_FOUND: The configured match is unavailable.' using errcode = 'PT404';
  end if;

  perform public.resolve_predictions_for_match(target_match_id);

  insert into public.prediction_admin_audit_events (
    tournament_id, actor_id, action_type, match_id, reason, metadata
  ) values (
    target_tournament_id,
    actor,
    'match_predictions_updated',
    target_match_id,
    trim(reason),
    jsonb_build_object('is_enabled', enabled, 'is_cancelled', cancelled)
  );

  return jsonb_build_object(
    'matchId', saved_match.match_id,
    'isEnabled', saved_match.is_enabled,
    'isCancelled', saved_match.cancelled_at is not null
  );
end;
$$;

revoke all on function public.normalize_player_access_code(text) from public, anon, authenticated;
revoke all on function public.prediction_sha256(text) from public, anon, authenticated;
revoke all on function public.generate_player_access_code() from public, anon, authenticated;
revoke all on function public.assert_prediction_director(uuid) from public, anon, authenticated;
revoke all on function public.resolve_player_prediction_session(text, boolean) from public, anon, authenticated;
revoke all on function public.prediction_leaderboard_stats(uuid) from public, anon, authenticated;
revoke all on function public.prediction_public_payload(uuid, uuid) from public, anon, authenticated;
revoke all on function public.resolve_predictions_for_match(uuid) from public, anon, authenticated;
revoke all on function public.resolve_predictions_after_match_change() from public, anon, authenticated;

revoke all on function public.get_prediction_public_feed(text) from public, authenticated;
revoke all on function public.claim_player_prediction_access(text, text, text) from public, authenticated;
revoke all on function public.get_player_prediction_feed(text, text) from public, authenticated;
revoke all on function public.submit_player_prediction(text, uuid, uuid) from public, authenticated;
revoke all on function public.revoke_player_prediction_session(text) from public, authenticated;
grant execute on function public.get_prediction_public_feed(text) to anon;
grant execute on function public.claim_player_prediction_access(text, text, text) to anon;
grant execute on function public.get_player_prediction_feed(text, text) to anon;
grant execute on function public.submit_player_prediction(text, uuid, uuid) to anon;
grant execute on function public.revoke_player_prediction_session(text) to anon;

revoke all on function public.get_prediction_admin_dashboard(uuid, uuid) from public, anon;
revoke all on function public.provision_player_access_code(uuid, uuid, text) from public, anon;
revoke all on function public.update_prediction_settings(uuid, boolean, text, text) from public, anon;
revoke all on function public.invalidate_player_prediction(uuid, uuid, text) from public, anon;
revoke all on function public.update_prediction_match(uuid, uuid, boolean, boolean, text) from public, anon;
grant execute on function public.get_prediction_admin_dashboard(uuid, uuid) to authenticated;
grant execute on function public.provision_player_access_code(uuid, uuid, text) to authenticated;
grant execute on function public.update_prediction_settings(uuid, boolean, text, text) to authenticated;
grant execute on function public.invalidate_player_prediction(uuid, uuid, text) to authenticated;
grant execute on function public.update_prediction_match(uuid, uuid, boolean, boolean, text) to authenticated;

