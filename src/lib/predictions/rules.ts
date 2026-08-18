import type { MatchStatus } from "@/lib/domain/tournament";
import type { PredictionLeaderboardRow, PredictionAvailability } from "@/lib/predictions/types";

export function predictionAvailability(
  matchStatus: MatchStatus,
  globalEnabled: boolean,
  matchEnabled: boolean,
  cancelled: boolean,
): PredictionAvailability {
  if (cancelled || matchStatus === "cancelled") return "cancelled";
  return globalEnabled && matchEnabled && (matchStatus === "scheduled" || matchStatus === "ready")
    ? "open"
    : "locked";
}

export function compareLeaderboardRows(
  first: Omit<PredictionLeaderboardRow, "rank" | "isCurrentPlayer"> & { playerId: string },
  second: Omit<PredictionLeaderboardRow, "rank" | "isCurrentPlayer"> & { playerId: string },
): number {
  return second.score - first.score
    || second.correctPredictions - first.correctPredictions
    || second.totalPredictions - first.totalPredictions
    || first.displayName.localeCompare(second.displayName, "it", { sensitivity: "base" })
    || first.playerId.localeCompare(second.playerId);
}

export function normalizePlayerCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isPlayerCodeShape(value: string): boolean {
  return /^M26[A-F0-9]{12}$/.test(normalizePlayerCode(value));
}
