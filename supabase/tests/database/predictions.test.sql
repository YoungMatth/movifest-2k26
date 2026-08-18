begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(30);

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'e3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'm3-director@example.invalid', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e3000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'm3-scorekeeper@example.invalid', now(), now(), now());

insert into public.tournament_memberships (tournament_id, profile_id, role) values
  ('00000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'director'),
  ('00000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000002', 'scorekeeper');

insert into public.player_access_credentials (tournament_id, player_id, code_lookup, code_hash, code_hint) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000006002', public.prediction_sha256('M26AAAABBBBCCCC'), extensions.crypt('M26AAAABBBBCCCC', extensions.gen_salt('bf', 4)), 'CCCC'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000006005', public.prediction_sha256('M26DDDDEEEEFFFF'), extensions.crypt('M26DDDDEEEEFFFF', extensions.gen_salt('bf', 4)), 'FFFF');

select extensions.hasnt_table_privilege('anon', 'public.player_access_credentials', 'SELECT', 'anonymous users cannot enumerate access credentials');
select extensions.hasnt_table_privilege('anon', 'public.predictions', 'INSERT', 'anonymous users cannot insert arbitrary prediction rows');
select extensions.hasnt_table_privilege('authenticated', 'public.predictions', 'UPDATE', 'authenticated clients cannot edit authoritative prediction rows');

set local role anon;
select set_config('test.m3_token_one', (public.claim_player_prediction_access('movifest-2k26-3v3-open', 'M26-AAAA-BBBB-CCCC')->>'sessionToken'), true);
select extensions.ok(current_setting('test.m3_token_one') ~ '^[0-9a-f]{64}$', 'a valid player code claims an opaque player session');
select extensions.throws_ok(
  $$select public.claim_player_prediction_access('movifest-2k26-3v3-open', 'M26-0000-0000-0000')$$,
  'an invalid player code is rejected'
);
select extensions.throws_ok(
  $$select public.claim_player_prediction_access('movifest-2k26-3v3-open', 'M26-DDDD-EEEE-FFFF', current_setting('test.m3_token_one'))$$,
  'an active identity cannot be replaced by another player claim'
);
select extensions.is(
  public.get_player_prediction_feed('movifest-2k26-3v3-open', current_setting('test.m3_token_one'))->'player'->>'displayName',
  (select display_name from public.players where id = '00000000-0000-4000-8000-000000006002'),
  'the bearer session resolves only its attached tournament player'
);
select extensions.is(
  public.submit_player_prediction(current_setting('test.m3_token_one'), '00000000-0000-4000-8000-000000007008', '00000000-0000-4000-8000-000000005004')->>'selectedTeamId',
  '00000000-0000-4000-8000-000000005004',
  'a valid player session creates an eligible prediction'
);
select extensions.is(
  public.submit_player_prediction(current_setting('test.m3_token_one'), '00000000-0000-4000-8000-000000007008', '00000000-0000-4000-8000-000000005008')->>'selectedTeamId',
  '00000000-0000-4000-8000-000000005008',
  'the same player can change a prediction before lock'
);

reset role;
select extensions.is((select count(*)::integer from public.predictions where player_id = '00000000-0000-4000-8000-000000006002' and match_id = '00000000-0000-4000-8000-000000007008'), 1, 'the unique constraint prevents duplicate predictions');

set local role anon;
select set_config('test.m3_token_two', (public.claim_player_prediction_access('movifest-2k26-3v3-open', 'M26-DDDD-EEEE-FFFF')->>'sessionToken'), true);
select public.submit_player_prediction(current_setting('test.m3_token_two'), '00000000-0000-4000-8000-000000007008', '00000000-0000-4000-8000-000000005004');
reset role;
select extensions.is((select selected_team_id from public.predictions where player_id = '00000000-0000-4000-8000-000000006002' and match_id = '00000000-0000-4000-8000-000000007008'), '00000000-0000-4000-8000-000000005008'::uuid, 'another player session cannot modify the first player prediction');

update public.matches set status = 'live', started_at = now(), clock_updated_at = now(), version = version + 1 where id = '00000000-0000-4000-8000-000000007008';
set local role anon;
select extensions.throws_ok(
  $$select public.submit_player_prediction(current_setting('test.m3_token_one'), '00000000-0000-4000-8000-000000007008', '00000000-0000-4000-8000-000000005004')$$,
  'a prediction request that loses the match-start race is rejected by authoritative state'
);
reset role;
select extensions.is((select selected_team_id from public.predictions where player_id = '00000000-0000-4000-8000-000000006002' and match_id = '00000000-0000-4000-8000-000000007008'), '00000000-0000-4000-8000-000000005008'::uuid, 'a rejected post-start request leaves the locked pick unchanged');

update public.matches set status = 'finished', winner_team_id = '00000000-0000-4000-8000-000000005008', ended_at = now(), version = version + 1 where id = '00000000-0000-4000-8000-000000007008';
select extensions.is((select points_awarded from public.predictions where player_id = '00000000-0000-4000-8000-000000006002' and match_id = '00000000-0000-4000-8000-000000007008'), 1, 'match finalization resolves a correct pick to one point');
select extensions.is((select points_awarded from public.predictions where player_id = '00000000-0000-4000-8000-000000006005' and match_id = '00000000-0000-4000-8000-000000007008'), 0, 'a wrong pick receives zero points');
select public.resolve_predictions_for_match('00000000-0000-4000-8000-000000007008');
select public.resolve_predictions_for_match('00000000-0000-4000-8000-000000007008');
select extensions.is((select sum(points_awarded)::integer from public.predictions where match_id = '00000000-0000-4000-8000-000000007008' and player_id in ('00000000-0000-4000-8000-000000006002','00000000-0000-4000-8000-000000006005')), 1, 'reprocessing a finalized match is idempotent');

insert into public.predictions (tournament_id, player_id, match_id, selected_team_id)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000006002', '00000000-0000-4000-8000-000000007009', '00000000-0000-4000-8000-000000005007')
on conflict do nothing;
select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e3000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.update_prediction_match('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000007009', true, true, 'Official match cancellation test');
reset role;
select extensions.ok((select points_awarded = 0 and is_correct is null and resolved_at is null from public.predictions where player_id = '00000000-0000-4000-8000-000000006002' and match_id = '00000000-0000-4000-8000-000000007009'), 'cancelled match predictions are neutral and unresolved');
select extensions.is((public.get_prediction_public_feed('movifest-2k26-3v3-open')->'matches' @> '[{"matchId":"00000000-0000-4000-8000-000000007009","availability":"cancelled"}]'::jsonb), true, 'public feed describes cancelled matches intentionally');

delete from public.predictions where player_id in ('00000000-0000-4000-8000-000000006002','00000000-0000-4000-8000-000000006005');
insert into public.predictions (tournament_id, player_id, match_id, selected_team_id) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000006002', '00000000-0000-4000-8000-000000007001', (select winner_team_id from public.matches where id = '00000000-0000-4000-8000-000000007001')),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000006005', '00000000-0000-4000-8000-000000007001', (select winner_team_id from public.matches where id = '00000000-0000-4000-8000-000000007001'));
select public.resolve_predictions_for_match('00000000-0000-4000-8000-000000007001');
select extensions.is((select score from public.prediction_leaderboard_stats('00000000-0000-4000-8000-000000000001') where player_id = '00000000-0000-4000-8000-000000006002'), 1, 'leaderboard score derives from authoritative resolved predictions');
select extensions.ok(
  (select (first_entry.ordinality < second_entry.ordinality)
   from jsonb_array_elements(public.prediction_public_payload('00000000-0000-4000-8000-000000000001')->'leaderboard') with ordinality first_entry(value, ordinality),
        jsonb_array_elements(public.prediction_public_payload('00000000-0000-4000-8000-000000000001')->'leaderboard') with ordinality second_entry(value, ordinality)
   where first_entry.value->>'displayName' = (select display_name from public.players where id = '00000000-0000-4000-8000-000000006002')
     and second_entry.value->>'displayName' = (select display_name from public.players where id = '00000000-0000-4000-8000-000000006005')),
  'tied leaderboard rows use deterministic player-name ordering'
);

select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e3000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select set_config('test.m3_new_code', public.provision_player_access_code('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000006002', 'Compromised code replacement')->>'accessCode', true);
select extensions.ok(current_setting('test.m3_new_code') ~ '^M26-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$', 'Director regeneration returns one new printable random code');
select extensions.ok((select count(*) = 1 and bool_and(is_active) from public.player_access_credentials where player_id = '00000000-0000-4000-8000-000000006002' and is_active), 'regeneration leaves exactly one active credential');
reset role;
set local role anon;
select extensions.throws_ok($$select public.claim_player_prediction_access('movifest-2k26-3v3-open', 'M26-AAAA-BBBB-CCCC')$$, 'access-code regeneration invalidates the old code');
select extensions.ok((public.claim_player_prediction_access('movifest-2k26-3v3-open', current_setting('test.m3_new_code'))->>'sessionToken') ~ '^[0-9a-f]{64}$', 'the regenerated code can claim the same player identity');
select extensions.hasnt_function_privilege('anon', 'public.execute_match_command(uuid,text,integer,uuid,uuid,integer,text,text)', 'EXECUTE', 'prediction identity receives no staff scoring function privilege');
select extensions.ok(position('email' in public.get_prediction_public_feed('movifest-2k26-3v3-open')::text) = 0 and position('accessCode' in public.get_prediction_public_feed('movifest-2k26-3v3-open')::text) = 0 and position('codeHint' in public.get_prediction_public_feed('movifest-2k26-3v3-open')::text) = 0, 'public leaderboard leaks no email, access code, or credential hint');

reset role;
select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"e3000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select extensions.throws_ok($$select public.get_prediction_admin_dashboard('00000000-0000-4000-8000-000000000001')$$, 'scorekeepers cannot open Director prediction administration');
select extensions.throws_ok($$select public.provision_player_access_code('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000006005', 'Scorekeeper escalation attempt')$$, 'scorekeepers cannot provision or regenerate player codes');

reset role;
select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"e3000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select extensions.ok(public.get_prediction_admin_dashboard('00000000-0000-4000-8000-000000000001') ? 'players', 'an active tournament Director can access the scoped prediction dashboard');
select extensions.is((select count(*)::integer from public.prediction_admin_audit_events where tournament_id = '00000000-0000-4000-8000-000000000001' and actor_id = 'e3000000-0000-4000-8000-000000000001'), 2, 'exceptional Director actions are scoped and audited');

select extensions.finish();
rollback;
