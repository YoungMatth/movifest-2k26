-- STAGING/DEVELOPMENT ONLY: reset the dedicated scorekeeper rehearsal fixture.
-- Run explicitly after confirming the linked project is not production.

delete from public.match_audit_events
where match_id = '00000000-0000-4000-8000-000000007006';

delete from public.match_command_receipts
where match_id = '00000000-0000-4000-8000-000000007006';

update public.match_participants
set score = 0, team_fouls = 0, timeouts_remaining = 1, overtime_points = 0
where match_id = '00000000-0000-4000-8000-000000007006';

update public.matches
set
  status = 'ready',
  remaining_seconds = duration_seconds,
  started_at = null,
  clock_updated_at = null,
  paused_at = null,
  overtime_started_at = null,
  ended_at = null,
  possession_team_id = null,
  winner_team_id = null,
  last_play = null,
  version = 1
where id = '00000000-0000-4000-8000-000000007006'
  and tournament_id = '00000000-0000-4000-8000-000000000001';

