import "server-only";

import { createClient } from "@supabase/supabase-js";
import { predictionErrorFromDatabase } from "@/lib/predictions/errors";
import {
  parseClaimedPredictionSession,
  parsePlayerPredictionFeed,
  parsePredictionPublicFeed,
  parseSavedPrediction,
} from "@/lib/predictions/parsers";
import type { PredictionRepository } from "@/lib/predictions/repository";

export class SupabasePredictionRepository implements PredictionRepository {
  private readonly client;

  constructor(url: string, publishableKey: string, private readonly tournamentSlug: string) {
    this.client = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  async getPublicFeed() {
    const { data, error } = await this.client.rpc("get_prediction_public_feed", {
      tournament_slug: this.tournamentSlug,
    });
    if (error) throw predictionErrorFromDatabase(error);
    return parsePredictionPublicFeed(data);
  }

  async getPlayerFeed(sessionToken: string) {
    const { data, error } = await this.client.rpc("get_player_prediction_feed", {
      tournament_slug: this.tournamentSlug,
      session_token: sessionToken,
    });
    if (error) throw predictionErrorFromDatabase(error);
    return parsePlayerPredictionFeed(data);
  }

  async claimAccess(accessCode: string, existingSessionToken?: string) {
    const { data, error } = await this.client.rpc("claim_player_prediction_access", {
      tournament_slug: this.tournamentSlug,
      access_code: accessCode,
      existing_session_token: existingSessionToken ?? null,
    });
    if (error) throw predictionErrorFromDatabase(error);
    return parseClaimedPredictionSession(data);
  }

  async submitPick(sessionToken: string, matchId: string, teamId: string) {
    const { data, error } = await this.client.rpc("submit_player_prediction", {
      session_token: sessionToken,
      target_match_id: matchId,
      selected_team_id: teamId,
    });
    if (error) throw predictionErrorFromDatabase(error);
    return parseSavedPrediction(data);
  }

  async revokeSession(sessionToken: string): Promise<void> {
    const { error } = await this.client.rpc("revoke_player_prediction_session", {
      session_token: sessionToken,
    });
    if (error) throw predictionErrorFromDatabase(error);
  }
}
