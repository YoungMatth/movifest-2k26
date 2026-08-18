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
type ShootingUpdateRealtimeRow = DatabaseRow<"shooting_public_updates">;

export type MatchStateChange =
  | { kind: "match"; row: MatchRealtimeRow }
  | { kind: "participant"; row: ParticipantRealtimeRow };

interface MatchStateSubscriptionOptions {
  client: SupabaseClient<Database>;
  tournamentId: string;
  matchId?: string;
  onChange: (change: MatchStateChange) => void;
  onStatus?: (status: string) => void;
}

export interface MatchStateSubscription {
  channel: RealtimeChannel;
  unsubscribe: () => ReturnType<SupabaseClient<Database>["removeChannel"]>;
}

let publicBrowserClient: SupabaseClient<Database> | undefined;

export function createPublicSupabaseBrowserClient(): SupabaseClient<Database> {
  if (publicBrowserClient) return publicBrowserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) throw new Error("Public Supabase configuration is unavailable.");
  publicBrowserClient = createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return publicBrowserClient;
}

export function subscribeToTournamentMatchState({
  client,
  tournamentId,
  matchId,
  onChange,
  onStatus,
}: MatchStateSubscriptionOptions): MatchStateSubscription {
  const matchFilter = matchId ? `id=eq.${matchId}` : `tournament_id=eq.${tournamentId}`;
  const participantFilter = matchId ? `match_id=eq.${matchId}` : `tournament_id=eq.${tournamentId}`;
  const channel = client
    .channel(`match-state:${tournamentId}:${matchId ?? "all"}:${crypto.randomUUID()}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "matches", filter: matchFilter },
      (payload: RealtimePostgresChangesPayload<MatchRealtimeRow>) => {
        if (payload.eventType === "UPDATE") onChange({ kind: "match", row: payload.new });
      },
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "match_participants", filter: participantFilter },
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

export function subscribeToShootingContestUpdates({
  client,
  tournamentId,
  contestId,
  onChange,
  onStatus,
}: {
  client: SupabaseClient<Database>;
  tournamentId: string;
  contestId: string;
  onChange: (row: ShootingUpdateRealtimeRow) => void;
  onStatus?: (status: string) => void;
}): MatchStateSubscription {
  const channel = client
    .channel(`shooting-state:${contestId}:${crypto.randomUUID()}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "shooting_public_updates", filter: `contest_id=eq.${contestId}` },
      (payload: RealtimePostgresChangesPayload<ShootingUpdateRealtimeRow>) => {
        if (payload.eventType === "UPDATE" && payload.new.tournament_id === tournamentId) onChange(payload.new);
      },
    )
    .subscribe((status) => onStatus?.(status));
  return { channel, unsubscribe: () => client.removeChannel(channel) };
}
