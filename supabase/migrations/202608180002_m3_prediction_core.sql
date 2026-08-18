-- MOVIFEST 2K26 M3: private player identity and Pick'em storage.

create table public.prediction_settings (
  tournament_id uuid primary key references public.tournaments(id) on delete cascade,
  is_enabled boolean not null default true,
  correct_pick_points integer not null default 1 check (correct_pick_points between 0 and 100),
  prize_copy text not null default 'Food + drink prize for the Pick''em leader.' check (char_length(prize_copy) between 1 and 240),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.player_access_credentials (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  player_id uuid not null,
  code_lookup text not null unique check (code_lookup ~ '^[0-9a-f]{64}$'),
  code_hash text not null check (char_length(code_hash) between 40 and 100),
  code_hint text not null check (code_hint ~ '^[A-F0-9]{4}$'),
  generation integer not null default 1 check (generation > 0),
  is_active boolean not null default true,
  issued_at timestamptz not null default now(),
  invalidated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tournament_id),
  unique (tournament_id, player_id, generation),
  foreign key (player_id, tournament_id) references public.players(id, tournament_id) on delete cascade,
  check ((is_active and invalidated_at is null) or (not is_active and invalidated_at is not null))
);

create unique index player_access_one_active_credential
  on public.player_access_credentials (tournament_id, player_id)
  where is_active;

create table public.player_prediction_sessions (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  player_id uuid not null,
  credential_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, tournament_id),
  foreign key (player_id, tournament_id) references public.players(id, tournament_id) on delete cascade,
  foreign key (credential_id, tournament_id) references public.player_access_credentials(id, tournament_id) on delete cascade,
  check (expires_at > created_at),
  check (revoked_at is null or revoked_at >= created_at)
);

create index player_prediction_sessions_token_active
  on public.player_prediction_sessions (token_hash, expires_at)
  where revoked_at is null;
create index player_prediction_sessions_player_active
  on public.player_prediction_sessions (tournament_id, player_id)
  where revoked_at is null;

create table public.prediction_matches (
  match_id uuid primary key,
  tournament_id uuid not null,
  is_enabled boolean not null default true,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, tournament_id),
  foreign key (match_id, tournament_id) references public.matches(id, tournament_id) on delete cascade,
  check (
    (cancelled_at is null and cancellation_reason is null)
    or (cancelled_at is not null and char_length(cancellation_reason) between 8 and 240)
  )
);

create index prediction_matches_tournament_enabled
  on public.prediction_matches (tournament_id, is_enabled, match_id);

create table public.predictions (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  player_id uuid not null,
  match_id uuid not null,
  selected_team_id uuid not null,
  resolved_at timestamptz,
  is_correct boolean,
  points_awarded integer not null default 0 check (points_awarded between 0 and 100),
  invalidated_at timestamptz,
  invalidation_reason text,
  invalidated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tournament_id),
  unique (tournament_id, player_id, match_id),
  foreign key (player_id, tournament_id) references public.players(id, tournament_id) on delete cascade,
  foreign key (match_id, tournament_id) references public.prediction_matches(match_id, tournament_id) on delete cascade,
  foreign key (match_id, selected_team_id) references public.match_participants(match_id, team_id),
  check (
    (resolved_at is null and is_correct is null)
    or (resolved_at is not null and is_correct is not null)
  ),
  check ((is_correct is true) or points_awarded = 0),
  check (
    (invalidated_at is null and invalidation_reason is null and invalidated_by is null)
    or (
      invalidated_at is not null
      and char_length(invalidation_reason) between 8 and 240
      and invalidated_by is not null
      and resolved_at is null
      and is_correct is null
      and points_awarded = 0
    )
  )
);

create index predictions_player_history
  on public.predictions (tournament_id, player_id, created_at desc);
create index predictions_match_resolution
  on public.predictions (match_id, invalidated_at, selected_team_id);

create table public.prediction_admin_audit_events (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action_type text not null check (action_type in (
    'settings_updated', 'access_provisioned', 'access_regenerated',
    'prediction_invalidated', 'match_predictions_updated'
  )),
  player_id uuid references public.players(id) on delete set null,
  prediction_id uuid references public.predictions(id) on delete set null,
  match_id uuid references public.matches(id) on delete set null,
  reason text not null check (char_length(reason) between 8 and 240),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index prediction_admin_audit_tournament_time
  on public.prediction_admin_audit_events (tournament_id, created_at desc);

create trigger prediction_settings_set_updated_at
  before update on public.prediction_settings
  for each row execute function public.set_updated_at();
create trigger player_access_credentials_set_updated_at
  before update on public.player_access_credentials
  for each row execute function public.set_updated_at();
create trigger prediction_matches_set_updated_at
  before update on public.prediction_matches
  for each row execute function public.set_updated_at();
create trigger predictions_set_updated_at
  before update on public.predictions
  for each row execute function public.set_updated_at();

create or replace function public.prevent_prediction_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Prediction administration audit events are append-only.' using errcode = '42501';
end;
$$;

create trigger prediction_admin_audit_immutable
  before update or delete on public.prediction_admin_audit_events
  for each row execute function public.prevent_prediction_audit_mutation();

alter table public.prediction_settings enable row level security;
alter table public.player_access_credentials enable row level security;
alter table public.player_prediction_sessions enable row level security;
alter table public.prediction_matches enable row level security;
alter table public.predictions enable row level security;
alter table public.prediction_admin_audit_events enable row level security;

revoke all on public.prediction_settings from public, anon, authenticated;
revoke all on public.player_access_credentials from public, anon, authenticated;
revoke all on public.player_prediction_sessions from public, anon, authenticated;
revoke all on public.prediction_matches from public, anon, authenticated;
revoke all on public.predictions from public, anon, authenticated;
revoke all on public.prediction_admin_audit_events from public, anon, authenticated;

revoke all on function public.prevent_prediction_audit_mutation() from public, anon, authenticated;
