begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(42);

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'e4000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'm4-director@example.invalid', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e4000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'm4-scorekeeper@example.invalid', now(), now(), now());

insert into public.tournament_memberships (tournament_id, profile_id, role) values
  ('00000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'director'),
  ('00000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000002', 'scorekeeper');

select extensions.has_table('public', 'shooting_contests', 'shooting contest table exists');
select extensions.hasnt_table_privilege('anon', 'public.shooting_contests', 'SELECT', 'anonymous users cannot read hidden contest storage');
select extensions.hasnt_table_privilege('authenticated', 'public.shooting_runs', 'UPDATE', 'staff cannot bypass the shooting command boundary');

select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select set_config('test.m4_contest', (public.create_shooting_contest(
  '00000000-0000-4000-8000-000000000001', 'pgtap-3pt-contest', 'pgTAP 3PT Contest',
  '2026-09-03 21:30:00+02', true, 'Create rollback-only M4 contest fixture'
)->>'contestId'), true);
select extensions.ok(current_setting('test.m4_contest')::uuid is not null, 'Director can create a configured contest');

select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'add_registered_participant', 1, 'e4000000-0000-4000-8000-000000000101', '{"playerId":"00000000-0000-4000-8000-000000006001"}');
select extensions.ok((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') = '[]'::jsonb, 'eligible registered participant is accepted before round creation');
select extensions.throws_ok(
  $$select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'add_registered_participant', 2, 'e4000000-0000-4000-8000-000000000102', '{"playerId":"00000000-0000-4000-8000-000000006001"}')$$,
  'duplicate registered participant is rejected'
);
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'add_guest_participant', 2, 'e4000000-0000-4000-8000-000000000103', '{"guestName":"Guest Shooter","guestTeamName":"Guest Crew"}');
reset role;
select extensions.is((select count(*)::integer from public.shooting_participants where contest_id = current_setting('test.m4_contest')::uuid), 2, 'registered and guest participants share the contest start list');
select extensions.ok((select player_id is null from public.shooting_participants where contest_id = current_setting('test.m4_contest')::uuid and guest_name = 'Guest Shooter'), 'guest participant does not duplicate or gain a player identity');

set local role authenticated;
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'create_round', 3, 'e4000000-0000-4000-8000-000000000104', '{"name":"Qualifying","label":"QUALIFYING","advancingCount":"1","scoringMode":"simple","scoringConfig":{"minScore":0,"maxScore":40}}');
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'rounds'->0->>'scoringMode'), 'simple', 'simple scoring round is configurable');
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'create_round', 4, 'e4000000-0000-4000-8000-000000000105', '{"name":"Final","label":"FINAL","advancingCount":"","scoringMode":"detailed","scoringConfig":{"units":[{"id":"left","label":"Left","attempts":3,"pointValue":1,"bonusAttempts":1,"bonusPointValue":2},{"id":"right","label":"Right","attempts":3,"pointValue":2,"bonusAttempts":0,"bonusPointValue":0}]}}');
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'rounds'->1->>'scoringMode'), 'detailed', 'detailed scoring round preserves configurable units and values');
select set_config('test.m4_round_one', (public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'rounds'->0->>'id'), true);
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'open_round', 5, 'e4000000-0000-4000-8000-000000000106', jsonb_build_object('roundId', current_setting('test.m4_round_one')));
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->>'status'), 'live', 'Director opens the first configured round');
select set_config('test.m4_entry_one', (public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries'->0->>'id'), true);
select set_config('test.m4_entry_two', (public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries'->1->>'id'), true);

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select extensions.is((public.get_shooting_admin_dashboard('00000000-0000-4000-8000-000000000001')->>'role'), 'scorekeeper', 'Scorekeeper receives the scoped operator dashboard');
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'select_current_run', 6, 'e4000000-0000-4000-8000-000000000107', jsonb_build_object('roundEntryId', current_setting('test.m4_entry_one')));
select extensions.ok(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->>'currentRunId' is not null, 'Scorekeeper can select the current shooter');
select set_config('test.m4_run_one', (public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->>'currentRunId'), true);
select set_config('test.m4_submit_result', public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'submit_run', 7, 'e4000000-0000-4000-8000-000000000108', jsonb_build_object('runId', current_setting('test.m4_run_one'), 'score', 10, 'scoreBreakdown', jsonb_build_object('units', '[]'::jsonb), 'reason', ''))::text, true);
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'runs'->0->>'score')::integer, 10, 'Scorekeeper submits a valid simple total');
select extensions.is(
  public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'submit_run', 7, 'e4000000-0000-4000-8000-000000000108', jsonb_build_object('runId', current_setting('test.m4_run_one'), 'score', 10, 'scoreBreakdown', jsonb_build_object('units', '[]'::jsonb), 'reason', ''))::text,
  current_setting('test.m4_submit_result'),
  'exact retry returns the original idempotent receipt'
);
select extensions.throws_ok(
  $$select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'correct_run', 8, 'e4000000-0000-4000-8000-000000000109', jsonb_build_object('runId', current_setting('test.m4_run_one'), 'score', 11, 'reason', 'Scorekeeper correction attempt'))$$,
  'Scorekeeper cannot correct a completed score'
);
reset role;
set local role anon;
select extensions.throws_ok(
  $$select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'select_current_run', 8, 'e4000000-0000-4000-8000-000000000110', jsonb_build_object('roundEntryId', current_setting('test.m4_entry_two')))$$,
  'anonymous and Pickem player contexts cannot write contest state'
);

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'correct_run', 8, 'e4000000-0000-4000-8000-000000000111', jsonb_build_object('runId', current_setting('test.m4_run_one'), 'score', 10, 'reason', 'Director verified official score correction'));
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'runs'->0->>'revision')::integer, 3, 'Director correction is authorized, reasoned, and revisioned');

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'select_current_run', 9, 'e4000000-0000-4000-8000-000000000112', jsonb_build_object('roundEntryId', current_setting('test.m4_entry_two')));
select set_config('test.m4_run_two', (public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->>'currentRunId'), true);
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'submit_run', 10, 'e4000000-0000-4000-8000-000000000113', jsonb_build_object('runId', current_setting('test.m4_run_two'), 'score', 10, 'scoreBreakdown', jsonb_build_object('units', '[]'::jsonb), 'reason', ''));
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'runs'->1->>'score')::integer, 10, 'second valid simple run is stored once');

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'complete_round', 11, 'e4000000-0000-4000-8000-000000000114', jsonb_build_object('roundId', current_setting('test.m4_round_one'), 'reason', ''));
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'rounds'->0->>'status'), 'review', 'Director completes a fully scored round into review');
select extensions.is((select count(*)::integer from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') entry where entry->>'roundId' = current_setting('test.m4_round_one') and entry->>'qualificationState' = 'tied'), 2, 'equal unresolved scores remain explicitly tied');

select set_config('test.m4_winner_participant', (select entry->>'participantId' from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') entry where entry->>'id' = current_setting('test.m4_entry_one')), true);
select set_config('test.m4_other_participant', (select entry->>'participantId' from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') entry where entry->>'id' = current_setting('test.m4_entry_two')), true);
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'resolve_tie', 12, 'e4000000-0000-4000-8000-000000000115', jsonb_build_object('roundId', current_setting('test.m4_round_one'), 'participantIds', jsonb_build_array(current_setting('test.m4_winner_participant'), current_setting('test.m4_other_participant')), 'reason', 'Official Director tie resolution order'));
select extensions.ok((select bool_and((entry->>'qualificationState') = 'waiting') from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') entry where entry->>'roundId' = current_setting('test.m4_round_one')), 'Director can confirm an audited tie resolution order');
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'confirm_qualifiers', 13, 'e4000000-0000-4000-8000-000000000116', jsonb_build_object('roundId', current_setting('test.m4_round_one'), 'participantIds', jsonb_build_array(current_setting('test.m4_winner_participant')), 'reason', 'Director confirms proposed finalist'));
select extensions.is((select entry->>'qualificationState' from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') entry where entry->>'id' = current_setting('test.m4_entry_one')), 'qualified', 'Director confirms the qualifier without destructive auto-advancement');
select set_config('test.m4_round_two', (public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'rounds'->1->>'id'), true);
select extensions.is((select count(*)::integer from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') entry where entry->>'roundId' = current_setting('test.m4_round_two')), 1, 'confirmed qualifier creates exactly one next-round entry');
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'open_round', 14, 'e4000000-0000-4000-8000-000000000117', jsonb_build_object('roundId', current_setting('test.m4_round_two')));
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'rounds'->1->>'status'), 'active', 'Director starts the confirmed next round');

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select set_config('test.m4_final_entry', (select entry->>'id' from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'entries') entry where entry->>'roundId' = current_setting('test.m4_round_two')), true);
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'select_current_run', 15, 'e4000000-0000-4000-8000-000000000118', jsonb_build_object('roundEntryId', current_setting('test.m4_final_entry')));
select set_config('test.m4_final_run', (public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->>'currentRunId'), true);
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'submit_run', 16, 'e4000000-0000-4000-8000-000000000119', jsonb_build_object('runId', current_setting('test.m4_final_run'), 'score', 0, 'scoreBreakdown', '{"units":[{"id":"left","made":2,"bonusMade":1},{"id":"right","made":2,"bonusMade":0}]}'::jsonb, 'reason', ''));
select extensions.is((select (run->>'score')::integer from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->'runs') run where run->>'id' = current_setting('test.m4_final_run')), 8, 'detailed mode calculates the server-authoritative total from configured units');

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'complete_round', 17, 'e4000000-0000-4000-8000-000000000120', jsonb_build_object('roundId', current_setting('test.m4_round_two'), 'reason', ''));
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->>'status'), 'review', 'final round completion enters explicit review');
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'finalize_contest', 18, 'e4000000-0000-4000-8000-000000000121', jsonb_build_object('participantId', current_setting('test.m4_winner_participant'), 'reason', 'Director declares official 3PT champion'));
reset role;
select extensions.is((public.shooting_contest_public_payload(current_setting('test.m4_contest')::uuid)->'winner'->>'participantId'), current_setting('test.m4_winner_participant'), 'final winner is published from confirmed contest state');
set local role authenticated;
select public.execute_shooting_command(current_setting('test.m4_contest')::uuid, 'correct_winner', 19, 'e4000000-0000-4000-8000-000000000122', jsonb_build_object('participantId', current_setting('test.m4_winner_participant'), 'reason', 'Director validates winner correction path'));
select extensions.is((public.get_shooting_staff_contest_state(current_setting('test.m4_contest')::uuid)->>'status'), 'complete', 'winner correction remains Director-only and contest-complete');

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select extensions.throws_ok(
  $$select public.create_shooting_contest('00000000-0000-4000-8000-000000000001', 'scorekeeper-contest', 'Denied contest', now(), false, 'Scorekeeper escalation attempt')$$,
  'Scorekeeper cannot create or configure a contest'
);
select extensions.throws_ok(
  $$select public.get_shooting_admin_dashboard('ffffffff-ffff-4fff-8fff-ffffffffffff')$$,
  'staff receive no 3PT authority outside their tournament'
);

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select set_config('test.m4_order_contest', (public.create_shooting_contest(
  '00000000-0000-4000-8000-000000000001', 'pgtap-3pt-order', 'pgTAP order fixture',
  '2026-09-03 20:30:00+02', false, 'Create rollback-only shooter order fixture'
)->>'contestId'), true);
select public.execute_shooting_command(current_setting('test.m4_order_contest')::uuid, 'add_registered_participant', 1, 'e4000000-0000-4000-8000-000000000201', '{"playerId":"00000000-0000-4000-8000-000000006002"}');
select public.execute_shooting_command(current_setting('test.m4_order_contest')::uuid, 'add_registered_participant', 2, 'e4000000-0000-4000-8000-000000000202', '{"playerId":"00000000-0000-4000-8000-000000006003"}');
select set_config('test.m4_order_participant', (public.get_shooting_staff_contest_state(current_setting('test.m4_order_contest')::uuid)->'participants'->0->>'id'), true);
select set_config('test.m4_displaced_participant', (public.get_shooting_staff_contest_state(current_setting('test.m4_order_contest')::uuid)->'participants'->1->>'id'), true);
select set_config('test.m4_order_result', public.reorder_shooting_participant(
  current_setting('test.m4_order_contest')::uuid,
  current_setting('test.m4_order_participant')::uuid,
  2,
  3,
  'e4000000-0000-4000-8000-000000000203'
)::text, true);
select extensions.is((current_setting('test.m4_order_result')::jsonb->>'revision')::integer, 4, 'Director can reorder a pre-contest start list');
select extensions.ok(
  (select (participant->>'sortOrder')::integer = 2 from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_order_contest')::uuid)->'participants') participant where participant->>'id' = current_setting('test.m4_order_participant'))
  and
  (select (participant->>'sortOrder')::integer = 1 from jsonb_array_elements(public.get_shooting_staff_contest_state(current_setting('test.m4_order_contest')::uuid)->'participants') participant where participant->>'id' = current_setting('test.m4_displaced_participant')),
  'occupied start-list positions swap atomically without duplicates'
);
select extensions.is(
  public.reorder_shooting_participant(current_setting('test.m4_order_contest')::uuid, current_setting('test.m4_order_participant')::uuid, 2, 3, 'e4000000-0000-4000-8000-000000000203')::text,
  current_setting('test.m4_order_result'),
  'exact shooter-order retry returns its original receipt'
);

reset role;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select extensions.throws_ok(
  $$select public.reorder_shooting_participant(current_setting('test.m4_order_contest')::uuid, current_setting('test.m4_order_participant')::uuid, 1, 4, 'e4000000-0000-4000-8000-000000000204')$$,
  'Scorekeeper cannot reorder the 3PT start list'
);

reset role;
select extensions.ok((select count(*) >= 19 from public.shooting_audit_events where contest_id = current_setting('test.m4_contest')::uuid and actor_id in ('e4000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000002')), 'material contest operations append actor-scoped audit events');
select extensions.throws_ok($$update public.shooting_audit_events set reason = 'tamper' where contest_id = current_setting('test.m4_contest')::uuid$$, 'audit events cannot be updated');
select extensions.throws_ok($$delete from public.shooting_audit_events where contest_id = current_setting('test.m4_contest')::uuid$$, 'audit events cannot be deleted');
select extensions.ok(position('actorId' in public.get_shooting_public_feed('movifest-2k26-3v3-open')::text) = 0 and position('scoringConfig' in public.get_shooting_public_feed('movifest-2k26-3v3-open')::text) = 0, 'public feed exposes neither audit actors nor hidden scoring configuration');
select extensions.is((select revision from public.shooting_public_updates where contest_id = current_setting('test.m4_contest')::uuid), (select version from public.shooting_contests where id = current_setting('test.m4_contest')::uuid), 'Realtime invalidation revision converges with authoritative contest revision');
select extensions.hasnt_function_privilege('anon', 'public.execute_shooting_command(uuid,text,integer,uuid,jsonb)', 'EXECUTE', 'guest and Pickem identities receive no contest command privilege');
select extensions.hasnt_function_privilege('anon', 'public.reorder_shooting_participant(uuid,uuid,integer,integer,uuid)', 'EXECUTE', 'anonymous identities receive no start-list reorder privilege');

select extensions.finish();
rollback;
