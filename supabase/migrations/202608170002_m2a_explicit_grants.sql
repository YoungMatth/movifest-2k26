-- M2A defense-in-depth grant hardening.
-- RLS remains the row authority; these grants remove inherited Data API capabilities not used by each role.

revoke all privileges on all tables in schema public from anon, authenticated;

grant select on public.tournaments, public.venues, public.courts, public.stages, public.groups, public.teams, public.players,
  public.team_roster_entries, public.group_memberships, public.matches, public.match_participants, public.standings,
  public.sponsors, public.announcements to anon, authenticated;

grant select, insert, update, delete on public.tournament_memberships to authenticated;
grant insert, update, delete on public.tournaments, public.venues, public.courts, public.stages, public.groups, public.teams,
  public.players, public.team_roster_entries, public.group_memberships, public.matches, public.match_participants,
  public.standings, public.sponsors, public.announcements to authenticated;

revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.enforce_match_participant_integrity() from public, anon, authenticated;
revoke execute on function public.is_tournament_staff(uuid, text[]) from public, anon;
grant execute on function public.is_tournament_staff(uuid, text[]) to authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
