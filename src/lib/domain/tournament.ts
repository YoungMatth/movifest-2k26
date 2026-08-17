export const MATCH_STATUSES = [
  "scheduled",
  "ready",
  "live",
  "paused",
  "overtime",
  "finished",
  "cancelled",
] as const;

export type MatchStatus = (typeof MATCH_STATUSES)[number];
export type ResultCode = "W" | "L";
export type TournamentStageKind = "group" | "single_elimination" | "final";
export type TournamentStageStatus = "draft" | "active" | "complete";

export interface TournamentRules {
  regulationSeconds: number;
  targetScore: number;
  overtimeTargetPoints: number;
  shotClockSeconds: number;
  foulPenaltyThreshold: number;
  doublePenaltyThreshold: number;
  tiebreakOrder: readonly ["wins", "head_to_head", "point_difference", "points_scored", "draw"];
}

export interface Tournament {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venueId: string;
  formatLabel: string;
  status: "draft" | "published" | "live" | "complete";
  rules: TournamentRules;
}

export interface Venue {
  id: string;
  name: string;
  address: string;
}

export interface Court {
  id: string;
  venueId: string;
  name: string;
  shortName: string;
  sortOrder: number;
  isActive: boolean;
}

export interface TournamentStage {
  id: string;
  tournamentId: string;
  name: string;
  kind: TournamentStageKind;
  sequence: number;
  status: TournamentStageStatus;
}

export interface Group {
  id: string;
  stageId: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface GroupMembership {
  id: string;
  groupId: string;
  teamId: string;
  seed?: number;
}

export interface Player {
  id: string;
  slug: string;
  displayName: string;
  number: number;
  city: string;
}

export interface RosterEntry {
  id: string;
  tournamentId: string;
  teamId: string;
  playerId: string;
  role: "captain" | "player" | "coach";
  status: "approved" | "pending" | "inactive";
}

export interface Team {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  city: string;
  mark: string;
  primaryColor: string;
  secondaryColor: string;
  status: "active" | "withdrawn";
}

export interface MatchParticipant {
  side: "home" | "away";
  teamId: string;
  score: number;
  teamFouls: number;
  timeoutsRemaining: number;
  overtimePoints: number;
}

export interface MatchTiming {
  durationSeconds: number;
  remainingSeconds: number;
  shotClockSeconds: number;
  startedAt?: string;
  clockUpdatedAt?: string;
  pausedAt?: string;
  overtimeStartedAt?: string;
  endedAt?: string;
}

export interface Match {
  id: string;
  tournamentId: string;
  stageId: string;
  roundLabel: string;
  groupId?: string;
  courtId: string;
  scheduledAt: string;
  status: MatchStatus;
  participants: readonly [MatchParticipant, MatchParticipant];
  timing: MatchTiming;
  targetScore: number;
  possessionTeamId?: string;
  winnerTeamId?: string;
  lastPlay?: string;
  isPublished: boolean;
}

export interface Standing {
  rank: number;
  groupId: string;
  teamId: string;
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDifference: number;
  form: ResultCode[];
}

export interface Sponsor {
  id: string;
  name: string;
  tier: "main" | "official" | "supporter";
  targetUrl?: string;
  isActive: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: "info" | "important" | "urgent";
  startsAt: string;
  endsAt?: string;
  isPublished: boolean;
}

export interface ProgramItem {
  time: string;
  title: string;
  note: string;
}

export interface TournamentSnapshot {
  tournament: Tournament;
  venues: Venue[];
  courts: Court[];
  stages: TournamentStage[];
  groups: Group[];
  groupMemberships: GroupMembership[];
  teams: Team[];
  players: Player[];
  rosterEntries: RosterEntry[];
  matches: Match[];
  sponsors: Sponsor[];
  announcements: Announcement[];
  program: ProgramItem[];
  updatedAt: string;
}

export type HomepageData = TournamentSnapshot;

export function findTeam(teams: Team[], teamId: string): Team {
  const team = teams.find((candidate) => candidate.id === teamId);
  if (!team) throw new Error(`Team not found: ${teamId}`);
  return team;
}

export function findGroup(groups: Group[], groupId: string): Group {
  const group = groups.find((candidate) => candidate.id === groupId);
  if (!group) throw new Error(`Group not found: ${groupId}`);
  return group;
}

export function findCourt(courts: Court[], courtId: string): Court {
  const court = courts.find((candidate) => candidate.id === courtId);
  if (!court) throw new Error(`Court not found: ${courtId}`);
  return court;
}

export function getParticipant(match: Match, side: MatchParticipant["side"]): MatchParticipant {
  const participant = match.participants.find((candidate) => candidate.side === side);
  if (!participant) throw new Error(`Match ${match.id} is missing its ${side} participant.`);
  return participant;
}

export function getTeamParticipant(match: Match, teamId: string): MatchParticipant {
  const participant = match.participants.find((candidate) => candidate.teamId === teamId);
  if (!participant) throw new Error(`Team ${teamId} is not a participant in match ${match.id}.`);
  return participant;
}

export function getPlayersForTeam(players: Player[], rosterEntries: RosterEntry[], teamId: string): Player[] {
  const playerIds = new Set(
    rosterEntries
      .filter((entry) => entry.teamId === teamId && entry.status === "approved" && entry.role !== "coach")
      .map((entry) => entry.playerId),
  );
  return players.filter((player) => playerIds.has(player.id));
}

export function isLiveMatchStatus(status: MatchStatus): boolean {
  return status === "live" || status === "paused" || status === "overtime";
}

export function isUpcomingMatchStatus(status: MatchStatus): boolean {
  return status === "scheduled" || status === "ready";
}

export function formatMatchTime(isoDate: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Rome",
  }).format(new Date(isoDate));
}

export function formatMatchDate(isoDate: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "short",
    timeZone: "Europe/Rome",
  }).format(new Date(isoDate));
}

export function formatGameClock(totalSeconds: number): string {
  const safeSeconds = Math.max(Math.floor(totalSeconds), 0);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
