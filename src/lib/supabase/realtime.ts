"use client";

import {
  createClient,
  type RealtimeChannel,
  type RealtimePostgresChangesPayload,
  type SupabaseClient,
} from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DatabaseRow } from "@/lib/supabase/mappers";

type MatchRealtimeRow = DatabaseRow<"matches">;
type ParticipantRealtimeRow = DatabaseRow<"match_participants">;

export type MatchStateChange =
  | { kind: "match"; row: MatchRealtimeRow }
  | { kind: "participant"; row: ParticipantRealtimeRow };

interface MatchStateSubscriptionOptions {
  client: SupabaseClient<Database>;
  tournamentId: string;
  onChange: (change: MatchStateChange) => void;
  onStatus?: (status: string) => void;
}

export interface MatchStateSubscription {
  channel: RealtimeChannel;
  unsubscribe: () => ReturnType<SupabaseClient<Database>["removeChannel"]>;
}

export function createPublicSupabaseBrowserClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) throw new Error("Public Supabase configuration is unavailable.");
  return createClient<Database>(url, publishableKey);
}

export function subscribeToTournamentMatchState({
  client,
  tournamentId,
  onChange,
  onStatus,
}: MatchStateSubscriptionOptions): MatchStateSubscription {
  const channel = client
    .channel(`match-state:${tournamentId}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "matches", filter: `tournament_id=eq.${tournamentId}` },
      (payload: RealtimePostgresChangesPayload<MatchRealtimeRow>) => {
        if (payload.eventType === "UPDATE") onChange({ kind: "match", row: payload.new });
      },
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "match_participants", filter: `tournament_id=eq.${tournamentId}` },
      (payload: RealtimePostgresChangesPayload<ParticipantRealtimeRow>) => {
        if (payload.eventType === "UPDATE") onChange({ kind: "participant", row: payload.new });
      },
    )
    .subscribe((status) => onStatus?.(status));

  return {
    channel,
    unsubscribe: () => client.removeChannel(channel),
  };
}
