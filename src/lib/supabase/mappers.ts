import { EVENT_TIME_ZONE } from "@/lib/config/event";
import type { Database, Json } from "@/lib/supabase/database.types";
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

type PublicTableName = keyof Database["public"]["Tables"];
export type DatabaseRow<Name extends PublicTableName> = Database["public"]["Tables"][Name]["Row"];

export type TournamentRow = Pick<DatabaseRow<"tournaments">,
  "id" | "slug" | "name" | "short_name" | "starts_at" | "ends_at" | "timezone" | "venue_id" |
  "format_label" | "status" | "rules" | "settings" | "updated_at"
>;
export type VenueRow = Pick<DatabaseRow<"venues">, "id" | "name" | "address">;
export type CourtRow = Pick<DatabaseRow<"courts">, "id" | "venue_id" | "name" | "short_name" | "sort_order" | "is_active">;
export type StageRow = Pick<DatabaseRow<"stages">, "id" | "tournament_id" | "name" | "kind" | "sequence" | "status">;
export type GroupRow = Pick<DatabaseRow<"groups">, "id" | "stage_id" | "slug" | "name" | "sort_order">;
export type GroupMembershipRow = Pick<DatabaseRow<"group_memberships">, "id" | "group_id" | "team_id" | "seed">;
export type TeamRow = Pick<DatabaseRow<"teams">, "id" | "slug" | "name" | "short_name" | "city" | "mark" | "primary_color" | "secondary_color" | "status">;
export type PlayerRow = Pick<DatabaseRow<"players">, "id" | "slug" | "display_name" | "number" | "city">;
export type RosterRow = Pick<DatabaseRow<"team_roster_entries">, "id" | "tournament_id" | "team_id" | "player_id" | "role" | "status">;
export type MatchRow = Pick<DatabaseRow<"matches">,
  "id" | "tournament_id" | "stage_id" | "group_id" | "round_label" | "court_id" | "scheduled_at" |
  "status" | "duration_seconds" | "remaining_seconds" | "shot_clock_seconds" | "started_at" |
  "clock_updated_at" | "paused_at" | "overtime_started_at" | "ended_at" | "target_score" |
  "possession_team_id" | "winner_team_id" | "last_play" | "version" | "is_published"
>;
export type MatchParticipantRow = Pick<DatabaseRow<"match_participants">,
  "match_id" | "side" | "team_id" | "score" | "team_fouls" | "timeouts_remaining" | "overtime_points"
>;
export type SponsorRow = Pick<DatabaseRow<"sponsors">, "id" | "name" | "tier" | "target_url" | "is_active">;
export type AnnouncementRow = Pick<DatabaseRow<"announcements">,
  "id" | "title" | "body" | "severity" | "starts_at" | "ends_at" | "is_published"
>;

export class TournamentDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TournamentDataError";
  }
}

const defaultRules: Tournament["rules"] = {
  regulationSeconds: 540,
  targetScore: 21,
  overtimeTargetPoints: 2,
  shotClockSeconds: 14,
  foulPenaltyThreshold: 7,
  doublePenaltyThreshold: 10,
  tiebreakOrder: ["wins", "head_to_head", "point_difference", "points_scored", "draw"],
};

function isEnumValue<T extends string>(value: string, values: readonly T[]): value is T {
  return values.some((candidate) => candidate === value);
}

function enumValue<T extends string>(value: string, values: readonly T[], label: string): T {
  if (!isEnumValue(value, values)) throw new TournamentDataError(`Invalid ${label} in the official tournament response.`);
  return value;
}

function required<T>(value: T | null, label: string): T {
  if (value === null) throw new TournamentDataError(`Missing ${label} in the official tournament response.`);
  return value;
}

function jsonObject(value: Json): { [key: string]: Json | undefined } | null {
  if (value === null || Array.isArray(value) || typeof value !== "object") return null;
  return value;
}

function positiveInteger(value: Json | undefined, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : fallback;
}

export function mapTournamentRules(value: Json): Tournament["rules"] {
  const rules = jsonObject(value);
  if (!rules) throw new TournamentDataError("Invalid tournament rules in the official tournament response.");
  return {
    regulationSeconds: positiveInteger(rules.regulation_seconds, defaultRules.regulationSeconds),
    targetScore: positiveInteger(rules.target_score, defaultRules.targetScore),
    overtimeTargetPoints: positiveInteger(rules.overtime_target_points, defaultRules.overtimeTargetPoints),
    shotClockSeconds: positiveInteger(rules.shot_clock_seconds, defaultRules.shotClockSeconds),
    foulPenaltyThreshold: positiveInteger(rules.foul_penalty_threshold, defaultRules.foulPenaltyThreshold),
    doublePenaltyThreshold: positiveInteger(rules.double_penalty_threshold, defaultRules.doublePenaltyThreshold),
    tiebreakOrder: defaultRules.tiebreakOrder,
  };
}

export function mapTournamentProgram(value: Json): ProgramItem[] {
  const settings = jsonObject(value);
  if (!settings || !Array.isArray(settings.program)) return [];
  return settings.program.flatMap((item) => {
    const row = jsonObject(item);
    if (!row || typeof row.time !== "string" || typeof row.title !== "string" || typeof row.note !== "string") return [];
    return [{ time: row.time, title: row.title, note: row.note }];
  });
}

export function mapTournamentRow(row: TournamentRow): Tournament {
  if (row.timezone !== EVENT_TIME_ZONE) throw new TournamentDataError("The official tournament timezone is not supported.");
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    timezone: row.timezone,
    venueId: required(row.venue_id, "primary venue"),
    formatLabel: row.format_label,
    status: enumValue(row.status, ["draft", "published", "live", "complete"], "tournament status"),
    rules: mapTournamentRules(row.rules),
  };
}

export function mapVenueRow(row: VenueRow): Venue {
  return { id: row.id, name: row.name, address: row.address };
}

export function mapCourtRow(row: CourtRow): Court {
  return { id: row.id, venueId: row.venue_id, name: row.name, shortName: row.short_name, sortOrder: row.sort_order, isActive: row.is_active };
}

export function mapStageRow(row: StageRow): TournamentStage {
  return {
    id: row.id,
    tournamentId: row.tournament_id,
    name: row.name,
    kind: enumValue(row.kind, ["group", "single_elimination", "final"], "stage kind"),
    sequence: row.sequence,
    status: enumValue(row.status, ["draft", "active", "complete"], "stage status"),
  };
}

export function mapGroupRow(row: GroupRow): Group {
  return { id: row.id, stageId: row.stage_id, slug: row.slug, name: row.name, sortOrder: row.sort_order };
}

export function mapGroupMembershipRow(row: GroupMembershipRow): GroupMembership {
  return { id: row.id, groupId: row.group_id, teamId: row.team_id, ...(row.seed === null ? {} : { seed: row.seed }) };
}

export function mapTeamRow(row: TeamRow): Team {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    city: row.city,
    mark: row.mark,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    status: enumValue(row.status, ["active", "withdrawn"], "team status"),
  };
}

export function mapPlayerRow(row: PlayerRow): Player {
  return { id: row.id, slug: row.slug, displayName: row.display_name, number: row.number, city: row.city };
}

export function mapRosterRow(row: RosterRow): RosterEntry {
  return {
    id: row.id,
    tournamentId: row.tournament_id,
    teamId: row.team_id,
    playerId: row.player_id,
    role: enumValue(row.role, ["captain", "player", "coach"], "roster role"),
    status: enumValue(row.status, ["approved", "pending", "inactive"], "roster status"),
  };
}

function mapMatchParticipantRow(row: MatchParticipantRow): MatchParticipant {
  return {
    side: enumValue(row.side, ["home", "away"], "participant side"),
    teamId: row.team_id,
    score: row.score,
    teamFouls: row.team_fouls,
    timeoutsRemaining: row.timeouts_remaining,
    overtimePoints: row.overtime_points,
  };
}

export function mapMatchRow(row: MatchRow, participantRows: MatchParticipantRow[]): Match {
  const participants = participantRows.filter((participant) => participant.match_id === row.id).map(mapMatchParticipantRow);
  const home = participants.find((participant) => participant.side === "home");
  const away = participants.find((participant) => participant.side === "away");
  if (!home || !away || participants.length !== 2 || home.teamId === away.teamId) {
    throw new TournamentDataError(`Match ${row.id} has an incomplete participant relationship.`);
  }

  return {
    id: row.id,
    version: row.version,
    tournamentId: row.tournament_id,
    stageId: row.stage_id,
    ...(row.group_id === null ? {} : { groupId: row.group_id }),
    roundLabel: row.round_label,
    courtId: row.court_id,
    scheduledAt: row.scheduled_at,
    status: enumValue(row.status, MATCH_STATUSES, "match status"),
    participants: [home, away],
    timing: {
      durationSeconds: row.duration_seconds,
      remainingSeconds: row.remaining_seconds,
      shotClockSeconds: row.shot_clock_seconds,
      ...(row.started_at === null ? {} : { startedAt: row.started_at }),
      ...(row.clock_updated_at === null ? {} : { clockUpdatedAt: row.clock_updated_at }),
      ...(row.paused_at === null ? {} : { pausedAt: row.paused_at }),
      ...(row.overtime_started_at === null ? {} : { overtimeStartedAt: row.overtime_started_at }),
      ...(row.ended_at === null ? {} : { endedAt: row.ended_at }),
    },
    targetScore: row.target_score,
    ...(row.possession_team_id === null ? {} : { possessionTeamId: row.possession_team_id }),
    ...(row.winner_team_id === null ? {} : { winnerTeamId: row.winner_team_id }),
    ...(row.last_play === null ? {} : { lastPlay: row.last_play }),
    isPublished: row.is_published,
  };
}

export function mapSponsorRow(row: SponsorRow): Sponsor {
  return {
    id: row.id,
    name: row.name,
    tier: enumValue(row.tier, ["main", "official", "supporter"], "sponsor tier"),
    ...(row.target_url === null ? {} : { targetUrl: row.target_url }),
    isActive: row.is_active,
  };
}

export function mapAnnouncementRow(row: AnnouncementRow): Announcement {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    severity: enumValue(row.severity, ["info", "important", "urgent"], "announcement severity"),
    startsAt: row.starts_at,
    ...(row.ends_at === null ? {} : { endsAt: row.ends_at }),
    isPublished: row.is_published,
  };
}

function requireRelated(set: ReadonlySet<string>, id: string, label: string): void {
  if (!set.has(id)) throw new TournamentDataError(`Incomplete ${label} relationship in the official tournament response.`);
}

export function assertSnapshotRelationships(snapshot: TournamentSnapshot): void {
  const venueIds = new Set(snapshot.venues.map((venue) => venue.id));
  const courtIds = new Set(snapshot.courts.map((court) => court.id));
  const stageIds = new Set(snapshot.stages.map((stage) => stage.id));
  const groupIds = new Set(snapshot.groups.map((group) => group.id));
  const teamIds = new Set(snapshot.teams.map((team) => team.id));
  const playerIds = new Set(snapshot.players.map((player) => player.id));

  requireRelated(venueIds, snapshot.tournament.venueId, "tournament venue");
  for (const court of snapshot.courts) requireRelated(venueIds, court.venueId, "court venue");
  for (const group of snapshot.groups) requireRelated(stageIds, group.stageId, "group stage");
  for (const membership of snapshot.groupMemberships) {
    requireRelated(groupIds, membership.groupId, "group membership group");
    requireRelated(teamIds, membership.teamId, "group membership team");
  }
  for (const roster of snapshot.rosterEntries) {
    requireRelated(teamIds, roster.teamId, "roster team");
    requireRelated(playerIds, roster.playerId, "roster player");
  }
  for (const match of snapshot.matches) {
    requireRelated(stageIds, match.stageId, "match stage");
    requireRelated(courtIds, match.courtId, "match court");
    if (match.groupId) requireRelated(groupIds, match.groupId, "match group");
    for (const participant of match.participants) requireRelated(teamIds, participant.teamId, "match team");
    const participantIds = new Set(match.participants.map((participant) => participant.teamId));
    if (match.winnerTeamId) requireRelated(participantIds, match.winnerTeamId, "match winner");
    if (match.possessionTeamId) requireRelated(participantIds, match.possessionTeamId, "match possession");
  }
}
