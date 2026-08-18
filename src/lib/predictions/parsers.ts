import type {
  ClaimedPredictionSession,
  PlayerPredictionFeed,
  PredictionLeaderboardRow,
  PredictionMatchState,
  PredictionPlayer,
  PredictionPublicFeed,
  PredictionSettings,
  SavedPrediction,
} from "@/lib/predictions/types";

function object(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid ${label} payload.`);
  return value as Record<string, unknown>;
}

function string(value: unknown, label: string): string {
  if (typeof value !== "string") throw new Error(`Invalid ${label}.`);
  return value;
}

function number(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Invalid ${label}.`);
  return value;
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new Error(`Invalid ${label}.`);
  return value;
}

function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`Invalid ${label}.`);
  return value;
}

function settings(value: unknown): PredictionSettings {
  const row = object(value, "prediction settings");
  return {
    isEnabled: boolean(row.isEnabled, "prediction enabled state"),
    correctPickPoints: number(row.correctPickPoints, "prediction points"),
    prizeCopy: string(row.prizeCopy, "prediction prize copy"),
  };
}

function matchState(value: unknown): PredictionMatchState {
  const row = object(value, "prediction match");
  const availability = string(row.availability, "prediction availability");
  if (availability !== "open" && availability !== "locked" && availability !== "cancelled") {
    throw new Error("Invalid prediction availability.");
  }
  return { matchId: string(row.matchId, "prediction match id"), availability };
}

function leaderboardRow(value: unknown): PredictionLeaderboardRow {
  const row = object(value, "prediction leaderboard row");
  return {
    rank: number(row.rank, "prediction rank"),
    displayName: string(row.displayName, "player display name"),
    teamName: string(row.teamName, "player team"),
    teamShortName: string(row.teamShortName, "player short team"),
    correctPredictions: number(row.correctPredictions, "correct prediction count"),
    totalPredictions: number(row.totalPredictions, "prediction count"),
    score: number(row.score, "prediction score"),
    currentStreak: number(row.currentStreak, "prediction streak"),
    isCurrentPlayer: boolean(row.isCurrentPlayer, "current-player state"),
  };
}

function player(value: unknown): PredictionPlayer {
  const row = object(value, "prediction player");
  return {
    displayName: string(row.displayName, "player display name"),
    teamName: string(row.teamName, "player team"),
    teamShortName: string(row.teamShortName, "player short team"),
  };
}

export function parsePredictionPublicFeed(value: unknown): PredictionPublicFeed {
  const payload = object(value, "public prediction feed");
  return {
    settings: settings(payload.settings),
    matches: list(payload.matches, "prediction matches").map(matchState),
    leaderboard: list(payload.leaderboard, "prediction leaderboard").map(leaderboardRow),
  };
}

export function parsePlayerPredictionFeed(value: unknown): PlayerPredictionFeed {
  const payload = object(value, "player prediction feed");
  const publicFeed = parsePredictionPublicFeed(payload);
  const stats = object(payload.stats, "prediction stats");
  return {
    ...publicFeed,
    player: player(payload.player),
    picks: list(payload.picks, "player predictions").map((value) => {
      const row = object(value, "player prediction");
      const status = string(row.status, "prediction status");
      if (!["open", "locked", "cancelled", "correct", "wrong"].includes(status)) throw new Error("Invalid prediction status.");
      return {
        matchId: string(row.matchId, "prediction match id"),
        selectedTeamId: string(row.selectedTeamId, "selected team id"),
        status: status as PlayerPredictionFeed["picks"][number]["status"],
        points: number(row.points, "prediction points"),
        updatedAt: string(row.updatedAt, "prediction updated time"),
      };
    }),
    stats: {
      correct: number(stats.correct, "correct prediction count"),
      total: number(stats.total, "prediction count"),
      score: number(stats.score, "prediction score"),
      currentStreak: number(stats.currentStreak, "prediction streak"),
    },
  };
}

export function parseClaimedPredictionSession(value: unknown): ClaimedPredictionSession {
  const payload = object(value, "claimed player session");
  return {
    sessionToken: string(payload.sessionToken, "player session token"),
    expiresAt: string(payload.expiresAt, "player session expiry"),
    player: player(payload.player),
  };
}

export function parseSavedPrediction(value: unknown): SavedPrediction {
  const payload = object(value, "saved prediction");
  return {
    predictionId: string(payload.predictionId, "prediction id"),
    matchId: string(payload.matchId, "prediction match id"),
    selectedTeamId: string(payload.selectedTeamId, "selected team id"),
    status: "open",
    updatedAt: string(payload.updatedAt, "prediction updated time"),
  };
}
