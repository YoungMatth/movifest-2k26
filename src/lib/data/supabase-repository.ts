import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { TournamentRepository } from "@/lib/data/tournament-repository";
import {
  MATCH_STATUSES,
  type Announcement,
  type Court,
  type Group,
  type GroupMembership,
  type Match,
  type MatchParticipant,
  type Player,
  type ProgramItem,
  type RosterEntry,
  type Sponsor,
  type Team,
  type Tournament,
  type TournamentSnapshot,
  type TournamentStage,
  type Venue,
} from "@/lib/domain/tournament";

type Row = Record<string, unknown>;

const defaultRules: Tournament["rules"] = {
  regulationSeconds: 540,
  targetScore: 21,
  overtimeTargetPoints: 2,
  shotClockSeconds: 14,
  foulPenaltyThreshold: 7,
  doublePenaltyThreshold: 10,
  tiebreakOrder: ["wins", "head_to_head", "point_difference", "points_scored", "draw"],
};

function asRow(value: unknown, label: string): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid ${label} row.`);
  return value as Row;
}

function stringValue(row: Row, key: string): string {
  const value = row[key];
  if (typeof value !== "string") throw new Error(`Expected ${key} to be a string.`);
  return value;
}

function optionalString(row: Row, key: string): string | undefined {
  const value = row[key];
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") throw new Error(`Expected ${key} to be a string or null.`);
  return value;
}

function numberValue(row: Row, key: string): number {
  const value = row[key];
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Expected ${key} to be a number.`);
  return value;
}

function booleanValue(row: Row, key: string): boolean {
  const value = row[key];
  if (typeof value !== "boolean") throw new Error(`Expected ${key} to be a boolean.`);
  return value;
}

function enumValue<const T extends readonly string[]>(row: Row, key: string, values: T): T[number] {
  const value = stringValue(row, key);
  if (!values.includes(value)) throw new Error(`Unexpected ${key}: ${value}`);
  return value as T[number];
}

function parseRules(value: unknown): Tournament["rules"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return defaultRules;
  const row = value as Row;
  return {
    regulationSeconds: typeof row.regulation_seconds === "number" ? row.regulation_seconds : defaultRules.regulationSeconds,
    targetScore: typeof row.target_score === "number" ? row.target_score : defaultRules.targetScore,
    overtimeTargetPoints: typeof row.overtime_target_points === "number" ? row.overtime_target_points : defaultRules.overtimeTargetPoints,
    shotClockSeconds: typeof row.shot_clock_seconds === "number" ? row.shot_clock_seconds : defaultRules.shotClockSeconds,
    foulPenaltyThreshold: typeof row.foul_penalty_threshold === "number" ? row.foul_penalty_threshold : defaultRules.foulPenaltyThreshold,
    doublePenaltyThreshold: typeof row.double_penalty_threshold === "number" ? row.double_penalty_threshold : defaultRules.doublePenaltyThreshold,
    tiebreakOrder: defaultRules.tiebreakOrder,
  };
}

function parseProgram(settings: unknown): ProgramItem[] {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) return [];
  const program = (settings as Row).program;
  if (!Array.isArray(program)) return [];
  return program.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Row;
    return typeof row.time === "string" && typeof row.title === "string" && typeof row.note === "string"
      ? [{ time: row.time, title: row.title, note: row.note }]
      : [];
  });
}

async function rowsFrom(query: PromiseLike<{ data: unknown; error: { message: string } | null }>, label: string): Promise<Row[]> {
  const { data, error } = await query;
  if (error) throw new Error(`Supabase ${label} query failed: ${error.message}`);
  if (!Array.isArray(data)) throw new Error(`Supabase ${label} query returned an invalid payload.`);
  return data.map((row) => asRow(row, label));
}

export class SupabaseTournamentRepository implements TournamentRepository {
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string, private readonly tournamentSlug: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  async getTournamentSnapshot(): Promise<TournamentSnapshot> {
    const { data, error } = await this.client
      .from("tournaments")
      .select("id,slug,name,short_name,starts_at,ends_at,timezone,venue_id,format_label,status,rules,settings,updated_at")
      .eq("slug", this.tournamentSlug)
      .eq("is_published", true)
      .single();

    if (error) throw new Error(`Supabase tournament query failed: ${error.message}`);
    const tournamentRow = asRow(data, "tournament");
    const tournamentId = stringValue(tournamentRow, "id");

    const [venueRows, courtRows, stageRows, groupRows, membershipRows, teamRows, playerRows, rosterRows, matchRows, sponsorRows, announcementRows] = await Promise.all([
      rowsFrom(this.client.from("venues").select("id,name,address").eq("tournament_id", tournamentId), "venues"),
      rowsFrom(this.client.from("courts").select("id,venue_id,name,short_name,sort_order,is_active").eq("tournament_id", tournamentId), "courts"),
      rowsFrom(this.client.from("stages").select("id,tournament_id,name,kind,sequence,status").eq("tournament_id", tournamentId), "stages"),
      rowsFrom(this.client.from("groups").select("id,stage_id,slug,name,sort_order").eq("tournament_id", tournamentId), "groups"),
      rowsFrom(this.client.from("group_memberships").select("id,group_id,team_id,seed").eq("tournament_id", tournamentId), "group memberships"),
      rowsFrom(this.client.from("teams").select("id,slug,name,short_name,city,mark,primary_color,secondary_color,status").eq("tournament_id", tournamentId).eq("is_published", true), "teams"),
      rowsFrom(this.client.from("players").select("id,slug,display_name,number,city").eq("tournament_id", tournamentId).eq("is_published", true), "players"),
      rowsFrom(this.client.from("team_roster_entries").select("id,tournament_id,team_id,player_id,role,status").eq("tournament_id", tournamentId), "roster entries"),
      rowsFrom(this.client.from("matches").select("id,tournament_id,stage_id,group_id,round_label,court_id,scheduled_at,status,duration_seconds,remaining_seconds,shot_clock_seconds,started_at,clock_updated_at,paused_at,overtime_started_at,ended_at,target_score,possession_team_id,winner_team_id,last_play,is_published").eq("tournament_id", tournamentId).eq("is_published", true), "matches"),
      rowsFrom(this.client.from("sponsors").select("id,name,tier,target_url,is_active").eq("tournament_id", tournamentId).eq("is_active", true), "sponsors"),
      rowsFrom(this.client.from("announcements").select("id,title,body,severity,starts_at,ends_at,is_published").eq("tournament_id", tournamentId).eq("is_published", true), "announcements"),
    ]);

    const matchIds = matchRows.map((row) => stringValue(row, "id"));
    const participantRows = matchIds.length > 0
      ? await rowsFrom(this.client.from("match_participants").select("match_id,side,team_id,score,team_fouls,timeouts_remaining,overtime_points").in("match_id", matchIds), "match participants")
      : [];

    const tournament: Tournament = {
      id: tournamentId,
      slug: stringValue(tournamentRow, "slug"),
      name: stringValue(tournamentRow, "name"),
      shortName: stringValue(tournamentRow, "short_name"),
      startsAt: stringValue(tournamentRow, "starts_at"),
      endsAt: stringValue(tournamentRow, "ends_at"),
      timezone: stringValue(tournamentRow, "timezone"),
      venueId: stringValue(tournamentRow, "venue_id"),
      formatLabel: stringValue(tournamentRow, "format_label"),
      status: enumValue(tournamentRow, "status", ["draft", "published", "live", "complete"] as const),
      rules: parseRules(tournamentRow.rules),
    };

    const venues: Venue[] = venueRows.map((row) => ({ id: stringValue(row, "id"), name: stringValue(row, "name"), address: stringValue(row, "address") }));
    const courts: Court[] = courtRows.map((row) => ({ id: stringValue(row, "id"), venueId: stringValue(row, "venue_id"), name: stringValue(row, "name"), shortName: stringValue(row, "short_name"), sortOrder: numberValue(row, "sort_order"), isActive: booleanValue(row, "is_active") }));
    const stages: TournamentStage[] = stageRows.map((row) => ({ id: stringValue(row, "id"), tournamentId: stringValue(row, "tournament_id"), name: stringValue(row, "name"), kind: enumValue(row, "kind", ["group", "single_elimination", "final"] as const), sequence: numberValue(row, "sequence"), status: enumValue(row, "status", ["draft", "active", "complete"] as const) }));
    const groups: Group[] = groupRows.map((row) => ({ id: stringValue(row, "id"), stageId: stringValue(row, "stage_id"), slug: stringValue(row, "slug"), name: stringValue(row, "name"), sortOrder: numberValue(row, "sort_order") }));
    const groupMemberships: GroupMembership[] = membershipRows.map((row) => ({ id: stringValue(row, "id"), groupId: stringValue(row, "group_id"), teamId: stringValue(row, "team_id"), seed: typeof row.seed === "number" ? row.seed : undefined }));
    const teams: Team[] = teamRows.map((row) => ({ id: stringValue(row, "id"), slug: stringValue(row, "slug"), name: stringValue(row, "name"), shortName: stringValue(row, "short_name"), city: stringValue(row, "city"), mark: stringValue(row, "mark"), primaryColor: stringValue(row, "primary_color"), secondaryColor: stringValue(row, "secondary_color"), status: enumValue(row, "status", ["active", "withdrawn"] as const) }));
    const players: Player[] = playerRows.map((row) => ({ id: stringValue(row, "id"), slug: stringValue(row, "slug"), displayName: stringValue(row, "display_name"), number: numberValue(row, "number"), city: stringValue(row, "city") }));
    const rosterEntries: RosterEntry[] = rosterRows.map((row) => ({ id: stringValue(row, "id"), tournamentId: stringValue(row, "tournament_id"), teamId: stringValue(row, "team_id"), playerId: stringValue(row, "player_id"), role: enumValue(row, "role", ["captain", "player", "coach"] as const), status: enumValue(row, "status", ["approved", "pending", "inactive"] as const) }));

    const matches: Match[] = matchRows.map((row) => {
      const participants = participantRows.filter((candidate) => stringValue(candidate, "match_id") === stringValue(row, "id")).map<MatchParticipant>((candidate) => ({
        side: enumValue(candidate, "side", ["home", "away"] as const),
        teamId: stringValue(candidate, "team_id"),
        score: numberValue(candidate, "score"),
        teamFouls: numberValue(candidate, "team_fouls"),
        timeoutsRemaining: numberValue(candidate, "timeouts_remaining"),
        overtimePoints: numberValue(candidate, "overtime_points"),
      }));
      const home = participants.find((participant) => participant.side === "home");
      const away = participants.find((participant) => participant.side === "away");
      if (!home || !away || participants.length !== 2) throw new Error(`Match ${stringValue(row, "id")} must have one home and one away participant.`);

      return {
        id: stringValue(row, "id"),
        tournamentId: stringValue(row, "tournament_id"),
        stageId: stringValue(row, "stage_id"),
        groupId: optionalString(row, "group_id"),
        roundLabel: stringValue(row, "round_label"),
        courtId: stringValue(row, "court_id"),
        scheduledAt: stringValue(row, "scheduled_at"),
        status: enumValue(row, "status", MATCH_STATUSES),
        participants: [home, away],
        timing: {
          durationSeconds: numberValue(row, "duration_seconds"),
          remainingSeconds: numberValue(row, "remaining_seconds"),
          shotClockSeconds: numberValue(row, "shot_clock_seconds"),
          startedAt: optionalString(row, "started_at"),
          clockUpdatedAt: optionalString(row, "clock_updated_at"),
          pausedAt: optionalString(row, "paused_at"),
          overtimeStartedAt: optionalString(row, "overtime_started_at"),
          endedAt: optionalString(row, "ended_at"),
        },
        targetScore: numberValue(row, "target_score"),
        possessionTeamId: optionalString(row, "possession_team_id"),
        winnerTeamId: optionalString(row, "winner_team_id"),
        lastPlay: optionalString(row, "last_play"),
        isPublished: booleanValue(row, "is_published"),
      };
    });

    const sponsors: Sponsor[] = sponsorRows.map((row) => ({ id: stringValue(row, "id"), name: stringValue(row, "name"), tier: enumValue(row, "tier", ["main", "official", "supporter"] as const), targetUrl: optionalString(row, "target_url"), isActive: booleanValue(row, "is_active") }));
    const announcements: Announcement[] = announcementRows.map((row) => ({ id: stringValue(row, "id"), title: stringValue(row, "title"), body: stringValue(row, "body"), severity: enumValue(row, "severity", ["info", "important", "urgent"] as const), startsAt: stringValue(row, "starts_at"), endsAt: optionalString(row, "ends_at"), isPublished: booleanValue(row, "is_published") }));

    return {
      tournament,
      venues,
      courts,
      stages,
      groups,
      groupMemberships,
      teams,
      players,
      rosterEntries,
      matches,
      sponsors,
      announcements,
      program: parseProgram(tournamentRow.settings),
      updatedAt: stringValue(tournamentRow, "updated_at"),
    };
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
