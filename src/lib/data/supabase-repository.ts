import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { TournamentRepository } from "@/lib/data/tournament-repository";
import type { Database } from "@/lib/supabase/database.types";
import {
  TournamentDataError,
  assertSnapshotRelationships,
  mapAnnouncementRow,
  mapCourtRow,
  mapGroupMembershipRow,
  mapGroupRow,
  mapMatchRow,
  mapPlayerRow,
  mapRosterRow,
  mapSponsorRow,
  mapStageRow,
  mapTeamRow,
  mapTournamentProgram,
  mapTournamentRow,
  mapVenueRow,
} from "@/lib/supabase/mappers";
import type { Match, Team, TournamentSnapshot } from "@/lib/domain/tournament";

interface QueryResult<T> {
  data: T | null;
  error: { code?: string; message: string } | null;
}

function queryData<T>(result: QueryResult<T>, label: string): T {
  if (result.error) {
    const code = result.error.code ? ` (${result.error.code})` : "";
    throw new TournamentDataError(`The official ${label} query failed${code}.`);
  }
  if (result.data === null) throw new TournamentDataError(`The official ${label} query returned no payload.`);
  return result.data;
}

export class SupabaseTournamentRepository implements TournamentRepository {
  private readonly client: SupabaseClient<Database>;

  constructor(url: string, publishableKey: string, private readonly tournamentSlug: string) {
    this.client = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  async getTournamentSnapshot(): Promise<TournamentSnapshot> {
    const tournamentResult = await this.client
      .from("tournaments")
      .select("id,slug,name,short_name,starts_at,ends_at,timezone,venue_id,format_label,status,rules,settings,updated_at")
      .eq("slug", this.tournamentSlug)
      .eq("is_published", true)
      .maybeSingle();

    if (tournamentResult.error) queryData(tournamentResult, "tournament");
    if (!tournamentResult.data) {
      throw new TournamentDataError("The configured tournament was not found or is not publicly available.");
    }

    const tournamentRow = tournamentResult.data;
    const tournamentId = tournamentRow.id;

    const [venueResult, courtResult, stageResult, groupResult, membershipResult, teamResult, playerResult, rosterResult, matchResult, sponsorResult, announcementResult] = await Promise.all([
      this.client.from("venues").select("id,name,address").eq("tournament_id", tournamentId).order("name"),
      this.client.from("courts").select("id,venue_id,name,short_name,sort_order,is_active").eq("tournament_id", tournamentId).order("sort_order"),
      this.client.from("stages").select("id,tournament_id,name,kind,sequence,status").eq("tournament_id", tournamentId).order("sequence"),
      this.client.from("groups").select("id,stage_id,slug,name,sort_order").eq("tournament_id", tournamentId).order("sort_order"),
      this.client.from("group_memberships").select("id,group_id,team_id,seed").eq("tournament_id", tournamentId).order("seed"),
      this.client.from("teams").select("id,slug,name,short_name,city,mark,primary_color,secondary_color,status").eq("tournament_id", tournamentId).eq("is_published", true).order("name"),
      this.client.from("players").select("id,slug,display_name,number,city").eq("tournament_id", tournamentId).eq("is_published", true).order("number"),
      this.client.from("team_roster_entries").select("id,tournament_id,team_id,player_id,role,status").eq("tournament_id", tournamentId).eq("status", "approved").order("team_id"),
      this.client.from("matches").select("id,tournament_id,stage_id,group_id,round_label,court_id,scheduled_at,status,duration_seconds,remaining_seconds,shot_clock_seconds,started_at,clock_updated_at,paused_at,overtime_started_at,ended_at,target_score,possession_team_id,winner_team_id,last_play,version,is_published").eq("tournament_id", tournamentId).eq("is_published", true).order("scheduled_at"),
      this.client.from("sponsors").select("id,name,tier,target_url,is_active").eq("tournament_id", tournamentId).eq("is_active", true).order("sort_order"),
      this.client.from("announcements").select("id,title,body,severity,starts_at,ends_at,is_published").eq("tournament_id", tournamentId).eq("is_published", true).order("starts_at"),
    ]);

    const venueRows = queryData(venueResult, "venues");
    const courtRows = queryData(courtResult, "courts");
    const stageRows = queryData(stageResult, "stages");
    const groupRows = queryData(groupResult, "groups");
    const membershipRows = queryData(membershipResult, "group memberships");
    const teamRows = queryData(teamResult, "teams");
    const playerRows = queryData(playerResult, "players");
    const rosterRows = queryData(rosterResult, "rosters");
    const matchRows = queryData(matchResult, "matches");
    const sponsorRows = queryData(sponsorResult, "sponsors");
    const announcementRows = queryData(announcementResult, "announcements");
    const matchIds = matchRows.map((match) => match.id);

    const participantRows = matchIds.length === 0
      ? []
      : queryData(
        await this.client
          .from("match_participants")
          .select("match_id,side,team_id,score,team_fouls,timeouts_remaining,overtime_points")
          .in("match_id", matchIds)
          .order("match_id")
          .order("side", { ascending: false }),
        "match participants",
      );

    const snapshot: TournamentSnapshot = {
      tournament: mapTournamentRow(tournamentRow),
      venues: venueRows.map(mapVenueRow),
      courts: courtRows.map(mapCourtRow),
      stages: stageRows.map(mapStageRow),
      groups: groupRows.map(mapGroupRow),
      groupMemberships: membershipRows.map(mapGroupMembershipRow),
      teams: teamRows.map(mapTeamRow),
      players: playerRows.map(mapPlayerRow),
      rosterEntries: rosterRows.map(mapRosterRow),
      matches: matchRows.map((match) => mapMatchRow(match, participantRows)),
      sponsors: sponsorRows.map(mapSponsorRow),
      announcements: announcementRows.map(mapAnnouncementRow),
      program: mapTournamentProgram(tournamentRow.settings),
      updatedAt: tournamentRow.updated_at,
    };

    assertSnapshotRelationships(snapshot);
    return snapshot;
  }

  async getHomepageData(): Promise<TournamentSnapshot> {
    return this.getTournamentSnapshot();
  }

  async getMatchById(matchId: string): Promise<Match | null> {
    return (await this.getTournamentSnapshot()).matches.find((match) => match.id === matchId) ?? null;
  }

  async getTeamBySlug(teamSlug: string): Promise<Team | null> {
    return (await this.getTournamentSnapshot()).teams.find((team) => team.slug === teamSlug) ?? null;
  }
}
