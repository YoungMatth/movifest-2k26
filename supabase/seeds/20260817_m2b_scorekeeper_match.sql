-- STAGING/DEVELOPMENT ONLY: reset the dedicated scorekeeper rehearsal fixture.
-- Run explicitly after confirming the linked project is not production.

do $$
begin
  if not exists (
    select 1
    from public.tournaments
    where id = '00000000-0000-4000-8000-000000000001'
      and slug = 'movifest-2k26-3v3-open'
      and name ilike '%MOVIFEST 2K26%'
  ) then
    raise exception 'M2C reset refused: the expected staging tournament fixture was not found.';
  end if;
end;
$$;

delete from public.match_audit_events
where match_id = '00000000-0000-4000-8000-000000007006';

delete from public.match_command_receipts
where match_id = '00000000-0000-4000-8000-000000007006';

update public.match_participants
set score = 0, team_fouls = 0, timeouts_remaining = 1, overtime_points = 0
where match_id = '00000000-0000-4000-8000-000000007006';

update public.matches
set
  round_label = 'STAGING REHEARSAL · NOT A REAL RESULT',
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
