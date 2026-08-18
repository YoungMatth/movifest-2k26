import type {
  ClaimedPredictionSession,
  PlayerPredictionFeed,
  PredictionPublicFeed,
  SavedPrediction,
} from "@/lib/predictions/types";

export interface PredictionRepository {
  getPublicFeed(): Promise<PredictionPublicFeed>;
  getPlayerFeed(sessionToken: string): Promise<PlayerPredictionFeed>;
  claimAccess(accessCode: string, existingSessionToken?: string): Promise<ClaimedPredictionSession>;
  submitPick(sessionToken: string, matchId: string, teamId: string): Promise<SavedPrediction>;
  revokeSession(sessionToken: string): Promise<void>;
}
