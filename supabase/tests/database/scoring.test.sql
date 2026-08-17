begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(48);

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'm2b-operator-1@example.invalid', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'm2b-operator-2@example.invalid', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'm2b-director@example.invalid', now(), now(), now());

insert into public.tournament_memberships (tournament_id, profile_id, role) values
  ('00000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'scorekeeper'),
  ('00000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'scorekeeper'),
  ('00000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003', 'director');

set local role anon;
select extensions.throws_ok(
  $$select public.execute_match_command('00000000-0000-4000-8000-000000007006', 'start', 1, 'e1000000-0000-4000-8000-000000000001')$$,
  'anonymous callers cannot execute scoring commands'
);
select extensions.hasnt_table_privilege('authenticated', 'public.matches', 'UPDATE', 'authenticated clients have no raw match update grant');

reset role;
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select extensions.is(
  (public.execute_match_command('00000000-0000-4000-8000-000000007006', 'start', 1, 'e1000000-0000-4000-8000-000000000002')->>'revision')::integer,
  2,
  'operator starts a ready match and advances one revision'
);
select extensions.is((select status from public.matches where id = '00000000-0000-4000-8000-000000007006'), 'live', 'start makes the match live');
select extensions.ok((select started_at is not null and clock_updated_at is not null from public.matches where id = '00000000-0000-4000-8000-000000007006'), 'start stores authoritative clock anchors');

select extensions.is(
  (public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_points', 2, 'e1000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000005006', 1)->>'revision')::integer,
  3,
  '+1 advances exactly one revision'
);
select extensions.is((select score from public.match_participants where match_id = '00000000-0000-4000-8000-000000007006' and side = 'home'), 1, '+1 changes the selected score');
select extensions.is(
  (public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_points', 2, 'e1000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000005006', 1)->>'replayed')::boolean,
  true,
  'a repeated idempotency key returns the stored result'
);
select extensions.is((select score from public.match_participants where match_id = '00000000-0000-4000-8000-000000007006' and side = 'home'), 1, 'idempotent replay does not double score');
select extensions.is((select count(*)::integer from public.match_command_receipts where idempotency_key = 'e1000000-0000-4000-8000-000000000003'), 1, 'idempotency receipt is unique');
select extensions.is((select count(*)::integer from public.match_audit_events where command_id = 'e1000000-0000-4000-8000-000000000003'), 1, 'idempotent replay creates one audit event');
select extensions.throws_ok(
  $$select public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_points', 2, 'e1000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000005006', 1)$$,
  'stale expected revision is rejected'
);

reset role;
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select extensions.throws_ok(
  $$select public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_points', 2, 'e1000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000005005', 2)$$,
  'a second device with stale state loses safely'
);
select extensions.is((select version from public.matches where id = '00000000-0000-4000-8000-000000007006'), 3, 'concurrent rejection leaves the revision unchanged');

reset role;
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_points', 3, 'e1000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000005005', 2)->>'revision')::integer, 4, '+2 is accepted');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_foul', 4, 'e1000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000005005')->>'revision')::integer, 5, 'foul increment is accepted');
select extensions.is((select team_fouls from public.match_participants where match_id = '00000000-0000-4000-8000-000000007006' and side = 'away'), 1, 'foul increment is persisted');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'remove_foul', 5, 'e1000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000005005')->>'revision')::integer, 6, 'foul decrement is accepted');
select extensions.is((select team_fouls from public.match_participants where match_id = '00000000-0000-4000-8000-000000007006' and side = 'away'), 0, 'fouls cannot drift after an increment/decrement pair');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'pause', 6, 'e1000000-0000-4000-8000-000000000009')->>'revision')::integer, 7, 'pause is accepted');
select extensions.is((select status from public.matches where id = '00000000-0000-4000-8000-000000007006'), 'paused', 'pause stores a frozen state');
select extensions.ok((select remaining_seconds between 0 and 540 from public.matches where id = '00000000-0000-4000-8000-000000007006'), 'pause materializes a bounded continuous clock');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'resume', 7, 'e1000000-0000-4000-8000-00000000000a')->>'revision')::integer, 8, 'resume is accepted');
select extensions.is((select status from public.matches where id = '00000000-0000-4000-8000-000000007006'), 'live', 'resume reanchors the live clock');
select extensions.throws_ok(
  $$select public.execute_match_command('00000000-0000-4000-8000-000000007006', 'director_score_correction', 8, 'e1000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-000000005006', 4, null, 'Operator correction attempt')$$,
  'operator cannot use director corrections'
);
select extensions.throws_ok(
  $$select public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_points', 8, 'e1000000-0000-4000-8000-00000000000c', 'ffffffff-ffff-4fff-8fff-ffffffffffff', 1)$$,
  'a non-participating team is rejected'
);
select extensions.throws_ok(
  $$select public.execute_match_command('00000000-0000-4000-8000-000000007006', 'undo', 8, 'e1000000-0000-4000-8000-00000000000d')$$,
  'undo refuses a non-reversible latest action'
);
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'add_points', 8, 'e1000000-0000-4000-8000-00000000000e', '00000000-0000-4000-8000-000000005006', 1)->>'revision')::integer, 9, 'new point can follow a resumed clock');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'undo', 9, 'e1000000-0000-4000-8000-00000000000f')->>'revision')::integer, 10, 'safe undo appends a new revision');
select extensions.is((select score from public.match_participants where match_id = '00000000-0000-4000-8000-000000007006' and side = 'home'), 1, 'safe undo restores the score');
select extensions.is((select count(*)::integer from public.match_audit_events where match_id = '00000000-0000-4000-8000-000000007006'), 9, 'successful commands produce an append-only history');

reset role;
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;

select extensions.throws_ok(
  $$select public.execute_match_command('00000000-0000-4000-8000-000000007006', 'director_score_correction', 10, 'e1000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000005006', 21, null, 'short')$$,
  'director correction rejects an insufficient reason'
);
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'director_score_correction', 10, 'e1000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000005006', 21, null, 'Referto cartaceo verificato')->>'revision')::integer, 11, 'director score correction is versioned');
select extensions.is((select reason from public.match_audit_events where command_id = 'e1000000-0000-4000-8000-000000000011'), 'Referto cartaceo verificato', 'director reason is preserved in audit');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007006', 'finalize', 11, 'e1000000-0000-4000-8000-000000000012')->>'revision')::integer, 12, 'first to 21 can be finalized');
select extensions.is((select status from public.matches where id = '00000000-0000-4000-8000-000000007006'), 'finished', 'finalization stores completion state');
select extensions.is((select winner_team_id from public.matches where id = '00000000-0000-4000-8000-000000007006'), '00000000-0000-4000-8000-000000005006'::uuid, 'finalization stores the official winner');
select extensions.ok((select played > 0 and source_version = 12 from public.standings where group_id = '00000000-0000-4000-8000-000000004002' and team_id = '00000000-0000-4000-8000-000000005006'), 'finalization refreshes persisted standings in the transaction');

select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007008', 'director_state_correction', 1, 'e1000000-0000-4000-8000-000000000013', null, null, 'overtime', 'Referto richiede overtime')->>'revision')::integer, 2, 'director can repair a match into overtime');
select extensions.is((select status from public.matches where id = '00000000-0000-4000-8000-000000007008'), 'overtime', 'overtime repair stores the correct state');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007008', 'add_points', 2, 'e1000000-0000-4000-8000-000000000014', '00000000-0000-4000-8000-000000005004', 2)->>'revision')::integer, 3, 'overtime +2 is accepted');
select extensions.is((select overtime_points from public.match_participants where match_id = '00000000-0000-4000-8000-000000007008' and side = 'home'), 2, 'overtime points are tracked separately');
select extensions.is((public.execute_match_command('00000000-0000-4000-8000-000000007008', 'finalize', 3, 'e1000000-0000-4000-8000-000000000015')->>'revision')::integer, 4, 'first to +2 overtime can be finalized');
select extensions.is((select winner_team_id from public.matches where id = '00000000-0000-4000-8000-000000007008'), '00000000-0000-4000-8000-000000005004'::uuid, 'overtime winner is official');

select extensions.hasnt_table_privilege('authenticated', 'public.match_audit_events', 'UPDATE', 'operators cannot edit audit rows');
select extensions.hasnt_table_privilege('authenticated', 'public.match_audit_events', 'DELETE', 'directors cannot delete audit rows');
select extensions.is((select count(*)::integer from public.match_audit_events where actor_id not in ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003')), 0, 'audit actor identity always comes from the verified session');

reset role;
set local role anon;
select extensions.is((select status from public.matches where id = '00000000-0000-4000-8000-000000007008'), 'finished', 'final state is readable through public RLS');

select extensions.finish();
rollback;
