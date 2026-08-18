-- MOVIFEST 2K26 M4 configurable 3PT contest core
-- Shooting contests are deliberately separate from match scoring: they have their own
-- configurable rounds, run revisions, command receipts, and immutable audit history.

create table public.shooting_contests (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 100),
  scheduled_at timestamptz not null,
  status text not null default 'upcoming' check (status in ('draft', 'upcoming', 'live', 'review', 'complete', 'cancelled')),
  active_round_id uuid,
  current_run_id uuid,
  winner_participant_id uuid,
  version integer not null default 1 check (version > 0),
  is_published boolean not null default false,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, slug),
  unique (id, tournament_id),
  check ((status <> 'live') or started_at is not null),
  check ((status <> 'complete') or (completed_at is not null and winner_participant_id is not null))
);

create table public.shooting_rounds (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  contest_id uuid not null,
  name text not null check (char_length(name) between 2 and 80),
  label text not null check (char_length(label) between 2 and 40),
  sequence integer not null check (sequence > 0),
  status text not null default 'upcoming' check (status in ('draft', 'upcoming', 'active', 'review', 'complete')),
  advancing_count integer check (advancing_count is null or advancing_count > 0),
  scoring_mode text not null default 'simple' check (scoring_mode in ('simple', 'detailed')),
  scoring_config jsonb not null default '{"minScore":0,"maxScore":99}'::jsonb check (jsonb_typeof(scoring_config) = 'object'),
  opened_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contest_id, sequence),
  unique (id, tournament_id),
  unique (id, tournament_id, contest_id),
  foreign key (contest_id, tournament_id) references public.shooting_contests(id, tournament_id) on delete cascade,
  check ((status <> 'active') or opened_at is not null),
  check ((status <> 'complete') or completed_at is not null)
);

create table public.shooting_participants (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  contest_id uuid not null,
  player_id uuid,
  guest_name text,
  guest_team_name text,
  sort_order integer not null check (sort_order > 0),
  status text not null default 'active' check (status in ('active', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contest_id, sort_order),
  unique (id, tournament_id),
  unique (id, tournament_id, contest_id),
  foreign key (contest_id, tournament_id) references public.shooting_contests(id, tournament_id) on delete cascade,
  foreign key (player_id, tournament_id) references public.players(id, tournament_id) on delete restrict,
  check (
    (player_id is not null and guest_name is null and guest_team_name is null)
    or
    (player_id is null and guest_name is not null and char_length(guest_name) between 2 and 100 and (guest_team_name is null or char_length(guest_team_name) between 2 and 100))
  )
);

create unique index shooting_participants_registered_unique
  on public.shooting_participants (contest_id, player_id)
  where player_id is not null;

create table public.shooting_round_entries (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  contest_id uuid not null,
  round_id uuid not null,
  participant_id uuid not null,
  seed_order integer not null check (seed_order > 0),
  qualification_state text not null default 'waiting' check (qualification_state in ('waiting', 'tied', 'qualified', 'eliminated', 'winner')),
  confirmed_rank integer check (confirmed_rank is null or confirmed_rank > 0),
  tie_resolution_order integer check (tie_resolution_order is null or tie_resolution_order > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (round_id, participant_id),
  unique (round_id, seed_order),
  unique (id, tournament_id),
  unique (id, tournament_id, contest_id, round_id),
  foreign key (round_id, tournament_id, contest_id) references public.shooting_rounds(id, tournament_id, contest_id) on delete cascade,
  foreign key (participant_id, tournament_id, contest_id) references public.shooting_participants(id, tournament_id, contest_id) on delete cascade
);

create table public.shooting_runs (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  contest_id uuid not null,
  round_id uuid not null,
  round_entry_id uuid not null,
  participant_id uuid not null,
  run_type text not null default 'primary' check (run_type in ('primary', 'tie_break')),
  sequence integer not null check (sequence > 0),
  status text not null default 'queued' check (status in ('queued', 'live', 'complete', 'void')),
  score integer check (score is null or score >= 0),
  score_breakdown jsonb check (score_breakdown is null or jsonb_typeof(score_breakdown) = 'object'),
  revision integer not null default 1 check (revision > 0),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (round_entry_id, run_type, sequence),
  unique (id, tournament_id),
  unique (id, tournament_id, contest_id),
  foreign key (round_entry_id, tournament_id, contest_id, round_id) references public.shooting_round_entries(id, tournament_id, contest_id, round_id) on delete cascade,
  foreign key (participant_id, tournament_id, contest_id) references public.shooting_participants(id, tournament_id, contest_id) on delete cascade,
  check ((status not in ('live', 'complete')) or started_at is not null),
  check ((status <> 'complete') or (completed_at is not null and score is not null))
);

alter table public.shooting_contests
  add constraint shooting_contests_active_round_fkey
    foreign key (active_round_id, tournament_id, id) references public.shooting_rounds(id, tournament_id, contest_id) deferrable initially deferred,
  add constraint shooting_contests_current_run_fkey
    foreign key (current_run_id, tournament_id, id) references public.shooting_runs(id, tournament_id, contest_id) deferrable initially deferred,
  add constraint shooting_contests_winner_participant_fkey
    foreign key (winner_participant_id, tournament_id, id) references public.shooting_participants(id, tournament_id, contest_id) deferrable initially deferred;

create table public.shooting_command_receipts (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  contest_id uuid not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  idempotency_key uuid not null,
  command_type text not null,
  expected_revision integer not null,
  result_revision integer not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default now(),
  unique (actor_id, idempotency_key),
  foreign key (contest_id, tournament_id) references public.shooting_contests(id, tournament_id) on delete cascade
);

create table public.shooting_audit_events (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  contest_id uuid not null,
  round_id uuid,
  run_id uuid,
  participant_id uuid,
  actor_id uuid not null references auth.users(id) on delete restrict,
  actor_role text not null check (actor_role in ('director', 'scorekeeper')),
  action text not null,
  reason text,
  before_state jsonb not null default '{}'::jsonb check (jsonb_typeof(before_state) = 'object'),
  after_state jsonb not null default '{}'::jsonb check (jsonb_typeof(after_state) = 'object'),
  delta jsonb not null default '{}'::jsonb check (jsonb_typeof(delta) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (contest_id, tournament_id) references public.shooting_contests(id, tournament_id) on delete cascade,
  foreign key (round_id, tournament_id, contest_id) references public.shooting_rounds(id, tournament_id, contest_id) on delete restrict,
  foreign key (run_id, tournament_id, contest_id) references public.shooting_runs(id, tournament_id, contest_id) on delete restrict,
  foreign key (participant_id, tournament_id, contest_id) references public.shooting_participants(id, tournament_id, contest_id) on delete restrict
);

create table public.shooting_public_updates (
  contest_id uuid primary key,
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  revision integer not null check (revision > 0),
  updated_at timestamptz not null default now(),
  foreign key (contest_id, tournament_id) references public.shooting_contests(id, tournament_id) on delete cascade
);

create index shooting_rounds_contest_sequence_idx on public.shooting_rounds (contest_id, sequence);
create index shooting_participants_contest_order_idx on public.shooting_participants (contest_id, sort_order);
create index shooting_entries_round_seed_idx on public.shooting_round_entries (round_id, seed_order);
create index shooting_runs_round_entry_idx on public.shooting_runs (round_id, round_entry_id, run_type, sequence);
create index shooting_audit_contest_created_idx on public.shooting_audit_events (contest_id, created_at desc);

create trigger shooting_contests_set_updated_at before update on public.shooting_contests for each row execute function public.set_updated_at();
create trigger shooting_rounds_set_updated_at before update on public.shooting_rounds for each row execute function public.set_updated_at();
create trigger shooting_participants_set_updated_at before update on public.shooting_participants for each row execute function public.set_updated_at();
create trigger shooting_entries_set_updated_at before update on public.shooting_round_entries for each row execute function public.set_updated_at();
create trigger shooting_runs_set_updated_at before update on public.shooting_runs for each row execute function public.set_updated_at();

create or replace function public.reject_shooting_history_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'SHOOTING_HISTORY_IMMUTABLE' using errcode = 'P0001';
end;
$$;

create trigger shooting_audit_immutable
  before update or delete on public.shooting_audit_events
  for each row execute function public.reject_shooting_history_mutation();

create trigger shooting_receipts_immutable
  before update or delete on public.shooting_command_receipts
  for each row execute function public.reject_shooting_history_mutation();

create or replace function public.publish_shooting_contest_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.shooting_public_updates (contest_id, tournament_id, revision, updated_at)
  values (new.id, new.tournament_id, new.version, now())
  on conflict (contest_id) do update
    set revision = excluded.revision,
        updated_at = excluded.updated_at;
  return new;
end;
$$;

create trigger shooting_contest_public_revision
  after insert or update of version, is_published, status, active_round_id, current_run_id, winner_participant_id
  on public.shooting_contests
  for each row execute function public.publish_shooting_contest_revision();

alter table public.shooting_contests enable row level security;
alter table public.shooting_rounds enable row level security;
alter table public.shooting_participants enable row level security;
alter table public.shooting_round_entries enable row level security;
alter table public.shooting_runs enable row level security;
alter table public.shooting_command_receipts enable row level security;
alter table public.shooting_audit_events enable row level security;
alter table public.shooting_public_updates enable row level security;

revoke all on table public.shooting_contests from anon, authenticated;
revoke all on table public.shooting_rounds from anon, authenticated;
revoke all on table public.shooting_participants from anon, authenticated;
revoke all on table public.shooting_round_entries from anon, authenticated;
revoke all on table public.shooting_runs from anon, authenticated;
revoke all on table public.shooting_command_receipts from anon, authenticated;
revoke all on table public.shooting_audit_events from anon, authenticated;
revoke all on table public.shooting_public_updates from anon, authenticated;

grant select on table public.shooting_public_updates to anon, authenticated;

create policy shooting_updates_public_read on public.shooting_public_updates
  for select to anon, authenticated
  using (
    exists (
      select 1
      from public.shooting_contests contest
      join public.tournaments tournament on tournament.id = contest.tournament_id
      where contest.id = shooting_public_updates.contest_id
        and contest.tournament_id = shooting_public_updates.tournament_id
        and contest.is_published
        and tournament.is_published
    )
  );

alter table public.shooting_public_updates replica identity full;
alter publication supabase_realtime add table public.shooting_public_updates;

revoke all on function public.reject_shooting_history_mutation() from public, anon, authenticated;
revoke all on function public.publish_shooting_contest_revision() from public, anon, authenticated;

