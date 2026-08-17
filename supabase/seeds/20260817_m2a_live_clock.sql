-- Development/staging data correction only. Never include this file in production migrations.
update public.matches
set clock_updated_at = started_at
where id = '00000000-0000-4000-8000-000000007007'
  and tournament_id = '00000000-0000-4000-8000-000000000001'
  and status = 'live';
