import { PredictionError } from "@/lib/predictions/errors";
import type { PredictionRepository } from "@/lib/predictions/repository";
import type { PlayerPick, PlayerPredictionFeed, PredictionPublicFeed } from "@/lib/predictions/types";

const player = { displayName: "Dario Ferri", teamName: "Ferrovia", teamShortName: "FER" };
const sessionToken = "demo-player-session-p-fer-01";
let openPick: PlayerPick = {
  matchId: "match-b3",
  selectedTeamId: "randagi",
  status: "open",
  points: 0,
  updatedAt: "2026-09-03T18:22:00+02:00",
};

const settings = {
  isEnabled: true,
  correctPickPoints: 1,
  prizeCopy: "La vetta Pick’em vince un premio food + drink. Dettagli al desk MOVIFEST.",
};

const matches: PredictionPublicFeed["matches"] = [
  { matchId: "match-a1", availability: "locked" },
  { matchId: "match-a2", availability: "locked" },
  { matchId: "match-b1", availability: "locked" },
  { matchId: "match-b2", availability: "locked" },
  { matchId: "match-a3", availability: "locked" },
  { matchId: "match-b3", availability: "open" },
  { matchId: "match-cross-1", availability: "open" },
];

const leaderboard: PredictionPublicFeed["leaderboard"] = [
  { rank: 1, displayName: "Malik Costa", teamName: "Rione 21", teamShortName: "R21", correctPredictions: 3, totalPredictions: 4, score: 3, currentStreak: 2, isCurrentPlayer: false },
  { rank: 2, displayName: "Dario Ferri", teamName: "Ferrovia", teamShortName: "FER", correctPredictions: 2, totalPredictions: 3, score: 2, currentStreak: 0, isCurrentPlayer: false },
  { rank: 3, displayName: "Alessandro Della Palma", teamName: "Linea Rossa", teamShortName: "LR", correctPredictions: 2, totalPredictions: 3, score: 2, currentStreak: 1, isCurrentPlayer: false },
  { rank: 4, displayName: "Leon Moretti", teamName: "Southside", teamShortName: "STH", correctPredictions: 1, totalPredictions: 2, score: 1, currentStreak: 1, isCurrentPlayer: false },
];

function publicFeed(current = false): PredictionPublicFeed {
  return {
    settings,
    matches,
    leaderboard: leaderboard.map((row) => ({ ...row, isCurrentPlayer: current && row.displayName === player.displayName })),
  };
}

function requireSession(token: string): void {
  if (token !== sessionToken) throw new PredictionError("Enter your player code again.", "PLAYER_SESSION_INVALID", 401);
}

export class DemoPredictionRepository implements PredictionRepository {
  async getPublicFeed(): Promise<PredictionPublicFeed> {
    return publicFeed();
  }

  async getPlayerFeed(token: string): Promise<PlayerPredictionFeed> {
    requireSession(token);
    return {
      ...publicFeed(true),
      player,
      picks: [
        openPick,
        { matchId: "match-a2", selectedTeamId: "southside", status: "wrong", points: 0, updatedAt: "2026-09-03T17:31:00+02:00" },
        { matchId: "match-a1", selectedTeamId: "ferrovia", status: "correct", points: 1, updatedAt: "2026-09-03T17:16:00+02:00" },
      ],
      stats: { correct: 2, total: 3, score: 2, currentStreak: 0 },
    };
  }

  async claimAccess(accessCode: string, existingSessionToken?: string) {
    if (existingSessionToken && existingSessionToken !== sessionToken) {
      throw new PredictionError("Use Not you? before entering another player code.", "IDENTITY_CONFLICT", 409);
    }
    if (accessCode.trim().toUpperCase() !== "M26-ABCD-0123-EF90") {
      throw new PredictionError("Check the MOVIFEST player code and try again.", "ACCESS_CODE_INVALID", 401);
    }
    return { sessionToken, expiresAt: "2026-09-04T23:30:00+02:00", player };
  }

  async submitPick(token: string, matchId: string, teamId: string) {
    requireSession(token);
    const state = matches.find((match) => match.matchId === matchId);
    if (!state || state.availability !== "open") {
      throw new PredictionError("This match has started and the pick is locked.", "PREDICTION_LOCKED", 409);
    }
    if (matchId !== "match-b3" && matchId !== "match-cross-1") {
      throw new PredictionError("This match is not open for Pick’em.", "PREDICTION_UNAVAILABLE", 404);
    }
    openPick = { matchId, selectedTeamId: teamId, status: "open", points: 0, updatedAt: new Date().toISOString() };
    return { predictionId: "demo-pick-open", matchId, selectedTeamId: teamId, status: "open" as const, updatedAt: openPick.updatedAt };
  }

  async revokeSession(token: string): Promise<void> {
    requireSession(token);
  }
}
