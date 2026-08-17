-- Official standings are derived by server-side triggers; Data API clients never edit the snapshot directly.

revoke insert, update, delete on public.standings from authenticated;
drop policy if exists standings_director_write on public.standings;

