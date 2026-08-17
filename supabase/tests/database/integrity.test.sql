begin;

create extension if not exists pgtap with schema extensions;

select extensions.plan(9);

select extensions.throws_ok(
  $$update public.match_participants set score = -1 where id = (select id from public.match_participants limit 1)$$,
  'scores cannot be negative'
);

select extensions.throws_ok(
  $$update public.match_participants set team_fouls = -1 where id = (select id from public.match_participants limit 1)$$,
  'team fouls cannot be negative'
);

select extensions.throws_ok(
  $$update public.matches set duration_seconds = 30 where id = '00000000-0000-4000-8000-000000007001'$$,
  'regulation duration has a sensible lower bound'
);

select extensions.throws_ok(
  $$update public.match_participants set team_id = '00000000-0000-4000-8000-000000005001' where match_id = '00000000-0000-4000-8000-000000007001' and side = 'away'$$,
  'a team cannot play itself'
);

select extensions.throws_ok(
  $$insert into public.group_memberships (tournament_id, group_id, team_id) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000004001', '00000000-0000-4000-8000-000000005001')$$,
  'duplicate group membership is prevented'
);

select extensions.throws_ok(
  $$update public.match_participants set side = 'middle' where id = (select id from public.match_participants limit 1)$$,
  'participant side values are constrained'
);

insert into public.tournaments (
  id, slug, name, short_name, starts_at, ends_at, timezone, format_label, status, is_published
) values (
  'f1000000-0000-4000-8000-000000000001', 'm2a-integrity-test', 'M2A integrity test', 'INTEGRITY',
  '2026-09-03T14:00:00Z', '2026-09-03T22:00:00Z', 'Europe/Rome', 'TEST', 'draft', false
);

select extensions.throws_ok(
  $$insert into public.group_memberships (tournament_id, group_id, team_id) values ('f1000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000004001', '00000000-0000-4000-8000-000000005001')$$,
  'cross-tournament relationships are rejected'
);

update public.matches
set winner_team_id = '00000000-0000-4000-8000-000000005002'
where id = '00000000-0000-4000-8000-000000007001';

select extensions.throws_ok(
  $$set constraints matches_participants_on_update immediate$$,
  'winner team must be a match participant'
);

delete from public.match_participants
where match_id = '00000000-0000-4000-8000-000000007003' and side = 'away';

select extensions.throws_ok(
  $$set constraints match_participants_integrity immediate$$,
  'every match must retain exactly one home and one away participant'
);

select extensions.finish();
rollback;
