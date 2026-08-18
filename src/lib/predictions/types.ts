import type { TournamentSnapshot } from "@/lib/domain/tournament";

export type PredictionAvailability = "open" | "locked" | "cancelled";
export type PlayerPickStatus = PredictionAvailability | "correct" | "wrong";

export interface PredictionSettings {
  isEnabled: boolean;
  correctPickPoints: number;
  prizeCopy: string;
}

export interface PredictionMatchState {
  matchId: string;
  availability: PredictionAvailability;
}

export interface PredictionLeaderboardRow {
  rank: number;
  displayName: string;
  teamName: string;
  teamShortName: string;
  correctPredictions: number;
  totalPredictions: number;
  score: number;
  currentStreak: number;
  isCurrentPlayer: boolean;
}

export interface PredictionPublicFeed {
  settings: PredictionSettings;
  matches: PredictionMatchState[];
  leaderboard: PredictionLeaderboardRow[];
}

export interface PredictionPlayer {
  displayName: string;
  teamName: string;
  teamShortName: string;
}

export interface PlayerPick {
  matchId: string;
  selectedTeamId: string;
  status: PlayerPickStatus;
  points: number;
  updatedAt: string;
}

export interface PredictionStats {
  correct: number;
  total: number;
  score: number;
  currentStreak: number;
}

export interface PlayerPredictionFeed extends PredictionPublicFeed {
  player: PredictionPlayer;
  picks: PlayerPick[];
  stats: PredictionStats;
}

export interface ClaimedPredictionSession {
  sessionToken: string;
  expiresAt: string;
  player: PredictionPlayer;
}

export interface SavedPrediction {
  predictionId: string;
  matchId: string;
  selectedTeamId: string;
  status: "open";
  updatedAt: string;
}

export interface PredictionPlayerAdminRow extends PredictionPlayer {
  playerId: string;
  credentialStatus: "active" | "not_provisioned";
  codeHint: string | null;
  generation: number | null;
  predictionCount: number;
  score: number;
}

export interface PredictionMatchAdminRow {
  matchId: string;
  roundLabel: string;
  scheduledAt: string;
  matchStatus: string;
  isEnabled: boolean;
  isCancelled: boolean;
  cancellationReason: string | null;
  predictionCount: number;
}

export interface InspectedPrediction {
  predictionId: string;
  matchId: string;
  selectedTeamId: string;
  roundLabel: string;
  status: PlayerPickStatus;
  points: number;
  invalidationReason: string | null;
}

export interface PredictionInspection {
  playerId: string;
  displayName: string;
  picks: InspectedPrediction[];
}

export interface PredictionAuditEvent {
  id: string;
  action: string;
  actorId: string;
  playerId: string | null;
  predictionId: string | null;
  matchId: string | null;
  reason: string;
  createdAt: string;
}

export interface PredictionAdminDashboard {
  settings: PredictionSettings;
  participantCount: number;
  players: PredictionPlayerAdminRow[];
  matches: PredictionMatchAdminRow[];
  leaderboard: PredictionLeaderboardRow[];
  inspection: PredictionInspection | null;
  audit: PredictionAuditEvent[];
}

export interface ProvisionedAccessCode {
  playerId: string;
  displayName: string;
  teamName: string;
  accessCode: string;
  codeHint: string;
  generation: number;
}

export interface PredictionAdminActionState {
  ok: boolean;
  message: string;
  provisioned?: ProvisionedAccessCode;
}

export interface PredictionPageData {
  tournament: Pick<TournamentSnapshot, "tournament" | "teams" | "groups" | "courts" | "matches">;
  feed: PredictionPublicFeed | PlayerPredictionFeed;
}

export function isPlayerPredictionFeed(feed: PredictionPublicFeed | PlayerPredictionFeed): feed is PlayerPredictionFeed {
  return "player" in feed;
}
