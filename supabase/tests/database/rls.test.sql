begin;

create extension if not exists pgtap with schema extensions;

select extensions.plan(15);

select extensions.is(
  (
    select count(*)::integer
    from pg_catalog.pg_class
    where relnamespace = 'public'::regnamespace
      and relname = any(array[
        'tournaments', 'tournament_memberships', 'venues', 'courts', 'stages', 'groups', 'teams', 'players',
        'team_roster_entries', 'group_memberships', 'matches', 'match_participants', 'standings', 'sponsors', 'announcements'
      ])
      and relrowsecurity
  ),
  15,
  'RLS is enabled on every exposed M2A table'
);

insert into public.tournaments (
  id, slug, name, short_name, starts_at, ends_at, timezone, format_label, status, is_published
) values (
  'f0000000-0000-4000-8000-000000000001', 'm2a-private-test', 'Private M2A test', 'PRIVATE',
  '2026-09-03T14:00:00Z', '2026-09-03T22:00:00Z', 'Europe/Rome', 'TEST', 'draft', false
);

insert into public.teams (
  id, tournament_id, slug, name, short_name, mark, primary_color, secondary_color, is_published
) values (
  'f0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001',
  'private-team', 'Private Team', 'PVT', 'P', '#101010', '#F4F0E8', false
);

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at)
values (
  '00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000010',
  'authenticated', 'authenticated', 'm2a-director@example.invalid', now(), now(), now()
);

insert into public.tournament_memberships (tournament_id, profile_id, role)
values ('00000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000010', 'director');

set local role anon;

select extensions.results_eq(
  $$select count(*)::bigint from public.tournaments where slug = 'movifest-2k26-3v3-open'$$,
  $$values (1::bigint)$$,
  'anonymous published-data read succeeds'
);

select extensions.results_eq(
  $$with changed as (update public.matches set round_label = round_label where id = '00000000-0000-4000-8000-000000007001' returning id) select count(*)::bigint from changed$$,
  $$values (0::bigint)$$,
  'anonymous match write fails'
);

select extensions.results_eq(
  $$with changed as (update public.match_participants set score = score + 1 where match_id = '00000000-0000-4000-8000-000000007001' returning id) select count(*)::bigint from changed$$,
  $$values (0::bigint)$$,
  'anonymous score update fails'
);

select extensions.results_eq(
  $$with changed as (update public.teams set city = city where id = '00000000-0000-4000-8000-000000005001' returning id) select count(*)::bigint from changed$$,
  $$values (0::bigint)$$,
  'anonymous team update fails'
);

select extensions.results_eq(
  $$with changed as (update public.players set city = city where id = '00000000-0000-4000-8000-000000006001' returning id) select count(*)::bigint from changed$$,
  $$values (0::bigint)$$,
  'anonymous player update fails'
);

select extensions.results_eq(
  $$with changed as (update public.sponsors set name = name where tournament_id = '00000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from changed$$,
  $$values (0::bigint)$$,
  'anonymous sponsor update fails'
);

select extensions.throws_ok(
  $$insert into public.tournament_memberships (tournament_id, profile_id, role) values ('00000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000010', 'scorekeeper')$$,
  'anonymous user cannot grant staff privileges'
);

select extensions.results_eq(
  $$select count(*)::bigint from public.tournaments where slug = 'm2a-private-test'$$,
  $$values (0::bigint)$$,
  'private tournament data does not leak'
);

select extensions.results_eq(
  $$select count(*)::bigint from public.teams where slug = 'private-team'$$,
  $$values (0::bigint)$$,
  'unpublished team data does not leak'
);

reset role;
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000011', true);
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000011","role":"authenticated"}', true);
set local role authenticated;

select extensions.results_eq(
  $$with changed as (update public.matches set round_label = round_label where id = '00000000-0000-4000-8000-000000007001' returning id) select count(*)::bigint from changed$$,
  $$values (0::bigint)$$,
  'authenticated non-admin match write fails'
);

select extensions.throws_ok(
  $$insert into public.tournament_memberships (tournament_id, profile_id, role) values ('00000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000010', 'content_editor')$$,
  'authenticated non-admin cannot grant staff privileges'
);

reset role;
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000010', true);
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000010","role":"authenticated"}', true);
set local role authenticated;

select extensions.results_eq(
  $$with changed as (update public.teams set city = city where id = '00000000-0000-4000-8000-000000005001' returning id) select count(*)::bigint from changed$$,
  $$values (1::bigint)$$,
  'authorized director content write succeeds'
);

select extensions.results_eq(
  $$with changed as (update public.matches set round_label = round_label where id = '00000000-0000-4000-8000-000000007001' returning id) select count(*)::bigint from changed$$,
  $$values (1::bigint)$$,
  'authorized director match preparation write succeeds'
);

select extensions.results_eq(
  $$with changed as (update public.sponsors set name = name where tournament_id = '00000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from changed$$,
  $$values (4::bigint)$$,
  'authorized director sponsor write succeeds'
);

select extensions.finish();
rollback;
