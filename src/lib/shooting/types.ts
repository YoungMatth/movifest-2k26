export const SHOOTING_CONTEST_STATUSES = ["draft", "upcoming", "live", "review", "complete", "cancelled"] as const;
export const SHOOTING_ROUND_STATUSES = ["draft", "upcoming", "active", "review", "complete"] as const;
export const SHOOTING_QUALIFICATION_STATES = ["waiting", "tied", "qualified", "eliminated", "winner"] as const;
export const SHOOTING_RUN_STATUSES = ["queued", "live", "complete", "void"] as const;

export type ShootingContestStatus = (typeof SHOOTING_CONTEST_STATUSES)[number];
export type ShootingRoundStatus = (typeof SHOOTING_ROUND_STATUSES)[number];
export type ShootingQualificationState = (typeof SHOOTING_QUALIFICATION_STATES)[number];
export type ShootingRunStatus = (typeof SHOOTING_RUN_STATUSES)[number];
export type ShootingScoringMode = "simple" | "detailed";

export interface SimpleScoringConfig {
  minScore: number;
  maxScore: number;
}

export interface DetailedScoringUnit {
  id: string;
  label: string;
  attempts: number;
  pointValue: number;
  bonusAttempts: number;
  bonusPointValue: number;
}

export interface DetailedScoringConfig {
  units: DetailedScoringUnit[];
}

export type ShootingScoringConfig = SimpleScoringConfig | DetailedScoringConfig;

export interface ShootingUnitResult {
  id: string;
  made: number;
  bonusMade: number;
}

export interface ShootingScoreBreakdown {
  units: ShootingUnitResult[];
}

export interface ShootingContest {
  id: string;
  tournamentId: string;
  slug: string;
  name: string;
  scheduledAt: string;
  status: ShootingContestStatus;
  activeRoundId?: string;
  currentRunId?: string;
  winnerParticipantId?: string;
  version: number;
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
}

export interface ShootingRound {
  id: string;
  name: string;
  label: string;
  sequence: number;
  status: ShootingRoundStatus;
  advancingCount?: number;
  scoringMode: ShootingScoringMode;
  openedAt?: string;
  completedAt?: string;
}

export interface ShootingParticipant {
  id: string;
  playerId?: string;
  displayName: string;
  teamName?: string;
  teamShortName?: string;
  isGuest: boolean;
  sortOrder: number;
  status: "active" | "withdrawn";
}

export interface ShootingRoundEntry {
  id: string;
  roundId: string;
  participantId: string;
  seedOrder: number;
  qualificationState: ShootingQualificationState;
  confirmedRank?: number;
  tieResolutionOrder?: number;
}

export interface ShootingRun {
  id: string;
  roundId: string;
  roundEntryId: string;
  participantId: string;
  runType: "primary" | "tie_break";
  sequence: number;
  status: ShootingRunStatus;
  score?: number;
  revision: number;
  startedAt?: string;
  completedAt?: string;
}

export interface ShootingWinner {
  participantId: string;
  displayName: string;
  teamName?: string;
  teamShortName?: string;
  score?: number;
}

export interface ShootingContestFeed {
  contest: ShootingContest;
  rounds: ShootingRound[];
  participants: ShootingParticipant[];
  entries: ShootingRoundEntry[];
  runs: ShootingRun[];
  winner?: ShootingWinner;
  updatedAt: string;
}

export interface ShootingContestSummary {
  contestId: string;
  name: string;
  scheduledAt: string;
  status: ShootingContestStatus;
  winner?: ShootingWinner;
}

export interface ShootingPublicFeed {
  featured: ShootingContestFeed | null;
  upcoming: ShootingContestSummary[];
  archive: ShootingContestSummary[];
  updatedAt: string;
}

export interface ShootingRankingRow {
  entry: ShootingRoundEntry;
  participant: ShootingParticipant;
  primaryScore?: number;
  tieBreakScore?: number;
  runStatus: "waiting" | "live" | "complete";
  rank?: number;
  isTied: boolean;
  proposedState: "waiting" | "proposed" | "tied" | "eliminated";
}

export interface ShootingRoundConfiguration {
  roundId: string;
  scoringConfig: ShootingScoringConfig;
}

export interface ShootingCandidatePlayer {
  playerId: string;
  displayName: string;
  teamName: string;
  teamShortName: string;
  alreadyParticipant: boolean;
}

export interface ShootingAuditEvent {
  id: string;
  action: string;
  actorRole: "director" | "scorekeeper";
  reason?: string;
  delta: Record<string, unknown>;
  createdAt: string;
}

export interface ShootingAdminDashboard {
  role: "director" | "scorekeeper";
  tournamentId: string;
  feed: ShootingContestFeed | null;
  roundConfigurations: ShootingRoundConfiguration[];
  candidatePlayers: ShootingCandidatePlayer[];
  audit: ShootingAuditEvent[];
}

export interface ShootingCommandResult {
  contestId: string;
  revision: number;
  commandType: string;
}

export interface ShootingActionState {
  ok: boolean;
  message: string;
}

