-- MOVIFEST 2K26 M1 public tournament core
-- Apply with `supabase db reset` locally or `supabase db push` against a linked project.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 120),
  short_name text not null check (char_length(short_name) between 2 and 50),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Europe/Rome',
  venue_id uuid,
  format_label text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'live', 'complete')),
  rules jsonb not null default '{}'::jsonb check (jsonb_typeof(rules) = 'object'),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (timezone = 'Europe/Rome'),
  check ((is_published = false) or (status <> 'draft')),
  check ((is_published = false) or (published_at is not null))
);

create table public.tournament_memberships (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  profile_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('director', 'scorekeeper', 'content_editor')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, profile_id, role)
);

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name text not null,
  address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tournament_id)
);

alter table public.tournaments
  add constraint tournaments_venue_id_fkey
  foreign key (venue_id) references public.venues(id) on delete set null;

create table public.courts (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  venue_id uuid not null,
  name text not null,
  short_name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, name),
  unique (id, tournament_id),
  foreign key (venue_id, tournament_id) references public.venues(id, tournament_id) on delete cascade
);

create table public.stages (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('group', 'single_elimination', 'final')),
  sequence integer not null check (sequence >= 0),
  status text not null default 'draft' check (status in ('draft', 'active', 'complete')),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, sequence),
  unique (id, tournament_id)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  stage_id uuid not null,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, slug),
  unique (id, tournament_id),
  unique (id, tournament_id, stage_id),
  foreign key (stage_id, tournament_id) references public.stages(id, tournament_id) on delete cascade
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 80),
  short_name text not null check (char_length(short_name) between 2 and 8),
  city text not null default '',
  mark text not null check (char_length(mark) between 1 and 4),
  primary_color text not null check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color text not null check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  status text not null default 'active' check (status in ('active', 'withdrawn')),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, slug),
  unique (id, tournament_id)
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  profile_id uuid references auth.users(id) on delete set null,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  display_name text not null check (char_length(display_name) between 2 and 100),
  number integer not null check (number between 0 and 99),
  city text not null default '',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, slug),
  unique (id, tournament_id)
);

create table public.team_roster_entries (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_id uuid not null,
  player_id uuid not null,
  role text not null default 'player' check (role in ('captain', 'player', 'coach')),
  status text not null default 'pending' check (status in ('approved', 'pending', 'inactive')),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, team_id, player_id),
  foreign key (team_id, tournament_id) references public.teams(id, tournament_id) on delete cascade,
  foreign key (player_id, tournament_id) references public.players(id, tournament_id) on delete cascade
);

create unique index team_roster_one_active_team_per_player
  on public.team_roster_entries (tournament_id, player_id)
  where status in ('approved', 'pending') and role <> 'coach';

create table public.group_memberships (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  group_id uuid not null,
  team_id uuid not null,
  seed integer check (seed is null or seed > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, team_id),
  foreign key (group_id, tournament_id) references public.groups(id, tournament_id) on delete cascade,
  foreign key (team_id, tournament_id) references public.teams(id, tournament_id) on delete cascade
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  stage_id uuid not null,
  group_id uuid,
  round_label text not null,
  sequence integer not null default 0,
  court_id uuid not null,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'ready', 'live', 'paused', 'overtime', 'finished', 'cancelled')),
  duration_seconds integer not null default 540 check (duration_seconds between 60 and 3600),
  remaining_seconds integer not null default 540 check (remaining_seconds >= 0 and remaining_seconds <= duration_seconds),
  shot_clock_seconds integer not null default 14 check (shot_clock_seconds between 1 and 60),
  started_at timestamptz,
  clock_updated_at timestamptz,
  paused_at timestamptz,
  overtime_started_at timestamptz,
  ended_at timestamptz,
  target_score integer not null default 21 check (target_score between 1 and 100),
  possession_team_id uuid,
  winner_team_id uuid,
  last_play text,
  version integer not null default 1 check (version > 0),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tournament_id),
  foreign key (stage_id, tournament_id) references public.stages(id, tournament_id),
  foreign key (group_id, tournament_id, stage_id) references public.groups(id, tournament_id, stage_id),
  foreign key (court_id, tournament_id) references public.courts(id, tournament_id),
  foreign key (possession_team_id, tournament_id) references public.teams(id, tournament_id),
  foreign key (winner_team_id, tournament_id) references public.teams(id, tournament_id),
  check ((status <> 'live') or (started_at is not null and clock_updated_at is not null)),
  check ((status <> 'paused') or (started_at is not null and clock_updated_at is not null and paused_at is not null)),
  check ((status <> 'overtime') or (started_at is not null and overtime_started_at is not null)),
  check ((status <> 'finished') or (ended_at is not null)),
  check (ended_at is null or started_at is null or ended_at >= started_at)
);

create table public.match_participants (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  match_id uuid not null,
  side text not null check (side in ('home', 'away')),
  team_id uuid not null,
  score integer not null default 0 check (score >= 0),
  team_fouls integer not null default 0 check (team_fouls >= 0),
  timeouts_remaining integer not null default 1 check (timeouts_remaining >= 0),
  overtime_points integer not null default 0 check (overtime_points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, side),
  unique (match_id, team_id),
  foreign key (match_id, tournament_id) references public.matches(id, tournament_id) on delete cascade,
  foreign key (team_id, tournament_id) references public.teams(id, tournament_id)
);

create table public.standings (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  group_id uuid not null,
  team_id uuid not null,
  played integer not null default 0 check (played >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  points_for integer not null default 0 check (points_for >= 0),
  points_against integer not null default 0 check (points_against >= 0),
  point_difference integer generated always as (points_for - points_against) stored,
  rank integer check (rank is null or rank > 0),
  tie_break jsonb not null default '{}'::jsonb check (jsonb_typeof(tie_break) = 'object'),
  computed_at timestamptz not null default now(),
  source_version integer not null default 1,
  check (wins + losses <= played),
  check (source_version > 0),
  unique (group_id, team_id),
  foreign key (group_id, tournament_id) references public.groups(id, tournament_id) on delete cascade,
  foreign key (team_id, tournament_id) references public.teams(id, tournament_id) on delete cascade
);

create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name text not null,
  tier text not null check (tier in ('main', 'official', 'supporter')),
  target_url text,
  sort_order integer not null default 0,
  active_from timestamptz,
  active_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (active_until is null or active_from is null or active_until > active_from)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  title text not null,
  body text not null,
  severity text not null default 'info' check (severity in ('info', 'important', 'urgent')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

create index tournament_memberships_profile_idx on public.tournament_memberships (profile_id, tournament_id) where is_active;
create index courts_tournament_sort_idx on public.courts (tournament_id, sort_order) where is_active;
create index stages_tournament_sequence_idx on public.stages (tournament_id, sequence);
create index groups_stage_sort_idx on public.groups (stage_id, sort_order);
create index group_memberships_group_idx on public.group_memberships (group_id, seed);
create index teams_tournament_status_idx on public.teams (tournament_id, status) where is_published;
create index players_tournament_published_idx on public.players (tournament_id) where is_published;
create index roster_team_status_idx on public.team_roster_entries (team_id, status);
create index matches_tournament_status_time_idx on public.matches (tournament_id, status, scheduled_at) where is_published;
create index matches_group_status_idx on public.matches (group_id, status) where group_id is not null;
create index match_participants_team_idx on public.match_participants (team_id, match_id);
create index standings_group_rank_idx on public.standings (group_id, rank);
create index announcements_active_idx on public.announcements (tournament_id, starts_at, ends_at) where is_published;
create index sponsors_active_idx on public.sponsors (tournament_id, sort_order) where is_active;

create trigger tournaments_set_updated_at before update on public.tournaments for each row execute function public.set_updated_at();
create trigger tournament_memberships_set_updated_at before update on public.tournament_memberships for each row execute function public.set_updated_at();
create trigger venues_set_updated_at before update on public.venues for each row execute function public.set_updated_at();
create trigger courts_set_updated_at before update on public.courts for each row execute function public.set_updated_at();
create trigger stages_set_updated_at before update on public.stages for each row execute function public.set_updated_at();
create trigger groups_set_updated_at before update on public.groups for each row execute function public.set_updated_at();
create trigger teams_set_updated_at before update on public.teams for each row execute function public.set_updated_at();
create trigger players_set_updated_at before update on public.players for each row execute function public.set_updated_at();
create trigger team_roster_entries_set_updated_at before update on public.team_roster_entries for each row execute function public.set_updated_at();
create trigger group_memberships_set_updated_at before update on public.group_memberships for each row execute function public.set_updated_at();
create trigger matches_set_updated_at before update on public.matches for each row execute function public.set_updated_at();
create trigger match_participants_set_updated_at before update on public.match_participants for each row execute function public.set_updated_at();
create trigger sponsors_set_updated_at before update on public.sponsors for each row execute function public.set_updated_at();
create trigger announcements_set_updated_at before update on public.announcements for each row execute function public.set_updated_at();

create or replace function public.enforce_match_participant_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_match_id uuid;
  target_match public.matches%rowtype;
  participant_count integer;
  side_count integer;
  team_count integer;
begin
  if tg_table_name = 'matches' then
    target_match_id := coalesce(new.id, old.id);
  else
    target_match_id := coalesce(new.match_id, old.match_id);
  end if;

  select * into target_match
  from public.matches
  where id = target_match_id;

  if not found then
    return null;
  end if;

  select count(*), count(distinct side), count(distinct team_id)
    into participant_count, side_count, team_count
  from public.match_participants
  where match_id = target_match_id;

  if participant_count <> 2 or side_count <> 2 or team_count <> 2 then
    raise exception 'A match must contain exactly one home team and one different away team.'
      using errcode = '23514';
  end if;

  if target_match.possession_team_id is not null and not exists (
    select 1 from public.match_participants
    where match_id = target_match_id and team_id = target_match.possession_team_id
  ) then
    raise exception 'Match possession_team_id must identify a participant.' using errcode = '23514';
  end if;

  if target_match.winner_team_id is not null and not exists (
    select 1 from public.match_participants
    where match_id = target_match_id and team_id = target_match.winner_team_id
  ) then
    raise exception 'Match winner_team_id must identify a participant.' using errcode = '23514';
  end if;

  return null;
end;
$$;

create constraint trigger matches_participants_on_insert
  after insert on public.matches
  deferrable initially deferred
  for each row execute function public.enforce_match_participant_integrity();

create constraint trigger matches_participants_on_update
  after update of possession_team_id, winner_team_id, tournament_id on public.matches
  deferrable initially deferred
  for each row execute function public.enforce_match_participant_integrity();

create constraint trigger match_participants_integrity
  after insert or update or delete on public.match_participants
  deferrable initially deferred
  for each row execute function public.enforce_match_participant_integrity();

create or replace function public.is_tournament_staff(target_tournament_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tournament_memberships membership
    where membership.tournament_id = target_tournament_id
      and membership.profile_id = auth.uid()
      and membership.is_active
      and membership.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_tournament_staff(uuid, text[]) from public;
grant execute on function public.is_tournament_staff(uuid, text[]) to authenticated;

alter table public.tournaments enable row level security;
alter table public.tournament_memberships enable row level security;
alter table public.venues enable row level security;
alter table public.courts enable row level security;
alter table public.stages enable row level security;
alter table public.groups enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.team_roster_entries enable row level security;
alter table public.group_memberships enable row level security;
alter table public.matches enable row level security;
alter table public.match_participants enable row level security;
alter table public.standings enable row level security;
alter table public.sponsors enable row level security;
alter table public.announcements enable row level security;

create policy tournaments_public_read on public.tournaments for select to anon, authenticated using (is_published);
create policy tournaments_director_update on public.tournaments for update to authenticated
  using (public.is_tournament_staff(id, array['director']))
  with check (public.is_tournament_staff(id, array['director']));
create policy memberships_self_or_director_read on public.tournament_memberships for select to authenticated using (profile_id = auth.uid() or public.is_tournament_staff(tournament_id, array['director']));
create policy memberships_director_write on public.tournament_memberships for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));

create policy venues_public_read on public.venues for select to anon, authenticated using (exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy courts_public_read on public.courts for select to anon, authenticated using (is_active and exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy stages_public_read on public.stages for select to anon, authenticated using (exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy groups_public_read on public.groups for select to anon, authenticated using (exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy teams_public_read on public.teams for select to anon, authenticated using (is_published and exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy players_public_read on public.players for select to anon, authenticated using (is_published and exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy rosters_public_read on public.team_roster_entries for select to anon, authenticated using (
  status = 'approved'
  and exists (select 1 from public.tournaments where id = tournament_id and is_published)
  and exists (select 1 from public.teams where id = team_id and tournament_id = team_roster_entries.tournament_id and is_published)
  and exists (select 1 from public.players where id = player_id and tournament_id = team_roster_entries.tournament_id and is_published)
);
create policy group_memberships_public_read on public.group_memberships for select to anon, authenticated using (
  exists (select 1 from public.tournaments where id = tournament_id and is_published)
  and exists (select 1 from public.teams where id = team_id and tournament_id = group_memberships.tournament_id and is_published)
);
create policy matches_public_read on public.matches for select to anon, authenticated using (is_published and exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy match_participants_public_read on public.match_participants for select to anon, authenticated using (
  exists (select 1 from public.matches where id = match_id and tournament_id = match_participants.tournament_id and is_published)
  and exists (select 1 from public.teams where id = team_id and tournament_id = match_participants.tournament_id and is_published)
);
create policy standings_public_read on public.standings for select to anon, authenticated using (
  exists (select 1 from public.tournaments where id = tournament_id and is_published)
  and exists (select 1 from public.teams where id = team_id and tournament_id = standings.tournament_id and is_published)
);
create policy sponsors_public_read on public.sponsors for select to anon, authenticated using (is_active and (active_from is null or active_from <= now()) and (active_until is null or active_until > now()) and exists (select 1 from public.tournaments where id = tournament_id and is_published));
create policy announcements_public_read on public.announcements for select to anon, authenticated using (is_published and starts_at <= now() and (ends_at is null or ends_at > now()) and exists (select 1 from public.tournaments where id = tournament_id and is_published));

create policy venues_director_write on public.venues for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy courts_director_write on public.courts for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy stages_director_write on public.stages for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy groups_director_write on public.groups for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy teams_content_write on public.teams for all to authenticated using (public.is_tournament_staff(tournament_id, array['director', 'content_editor'])) with check (public.is_tournament_staff(tournament_id, array['director', 'content_editor']));
create policy players_content_write on public.players for all to authenticated using (public.is_tournament_staff(tournament_id, array['director', 'content_editor'])) with check (public.is_tournament_staff(tournament_id, array['director', 'content_editor']));
create policy rosters_content_write on public.team_roster_entries for all to authenticated using (public.is_tournament_staff(tournament_id, array['director', 'content_editor'])) with check (public.is_tournament_staff(tournament_id, array['director', 'content_editor']));
create policy group_memberships_director_write on public.group_memberships for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy matches_director_write on public.matches for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy match_participants_director_write on public.match_participants for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy standings_director_write on public.standings for all to authenticated using (public.is_tournament_staff(tournament_id, array['director'])) with check (public.is_tournament_staff(tournament_id, array['director']));
create policy sponsors_staff_write on public.sponsors for all to authenticated using (public.is_tournament_staff(tournament_id, array['director', 'content_editor'])) with check (public.is_tournament_staff(tournament_id, array['director', 'content_editor']));
create policy announcements_staff_write on public.announcements for all to authenticated using (public.is_tournament_staff(tournament_id, array['director', 'content_editor'])) with check (public.is_tournament_staff(tournament_id, array['director', 'content_editor']));

grant usage on schema public to anon, authenticated;
grant select on public.tournaments, public.venues, public.courts, public.stages, public.groups, public.teams, public.players,
  public.team_roster_entries, public.group_memberships, public.matches, public.match_participants, public.standings,
  public.sponsors, public.announcements to anon, authenticated;
grant select, insert, update, delete on public.tournament_memberships to authenticated;
grant insert, update, delete on public.tournaments, public.venues, public.courts, public.stages, public.groups, public.teams,
  public.players, public.team_roster_entries, public.group_memberships, public.matches, public.match_participants,
  public.standings, public.sponsors, public.announcements to authenticated;

alter table public.matches replica identity full;
alter table public.match_participants replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.matches;
  alter publication supabase_realtime add table public.match_participants;
  alter publication supabase_realtime add table public.announcements;
exception
  when duplicate_object then null;
end;
$$;
