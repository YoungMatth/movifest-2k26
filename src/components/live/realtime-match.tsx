"use client";

import { useCallback, useEffect, useState } from "react";
import { LiveGame } from "@/components/live/live-game";
import { BroadcastMatch } from "@/components/tournament/broadcast-match";
import type { Court, Group, Match, Team } from "@/lib/domain/tournament";
import { classifyRevision, isDegradedChannelStatus, shouldRecoverOnChannelStatus } from "@/lib/realtime/recovery";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { subscribeToTournamentMatchState } from "@/lib/supabase/realtime";
import styles from "./realtime-match.module.css";

type PublicConnection = "connected" | "reconnecting" | "offline" | "static";

function useLiveMatch(initialMatch: Match) {
  const [match, setMatch] = useState(initialMatch);
  const [connection, setConnection] = useState<PublicConnection>(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ? "reconnecting" : "static",
  );
  const [recovered, setRecovered] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`/api/matches/${initialMatch.id}`, { cache: "no-store" });
      if (!response.ok) throw new Error("refresh failed");
      const payload = await response.json() as { match: Match };
      setMatch((current) => {
        const disposition = classifyRevision(current.version, payload.match.version);
        setRecovered(disposition === "gap");
        return disposition === "stale" ? current : payload.match;
      });
      setConnection("connected");
    } catch {
      setConnection(navigator.onLine ? "reconnecting" : "offline");
    }
  }, [initialMatch.id]);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return;
    const online = () => { setConnection("reconnecting"); void refresh(); };
    const offline = () => setConnection("offline");
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    if (!navigator.onLine) offline();

    const subscription = subscribeToTournamentMatchState({
      client: getSupabaseBrowserClient(),
      tournamentId: initialMatch.tournamentId,
      matchId: initialMatch.id,
      onChange: () => void refresh(),
      onStatus: (status) => {
        if (shouldRecoverOnChannelStatus(status)) { setConnection("connected"); void refresh(); }
        if (isDegradedChannelStatus(status)) setConnection("reconnecting");
      },
    });

    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
      void subscription.unsubscribe();
    };
  }, [initialMatch.id, initialMatch.tournamentId, refresh]);

  return { match, connection, recovered };
}

function ConnectionBadge({ state, recovered }: { state: PublicConnection; recovered: boolean }) {
  if (state === "static") return null;
  return (
    <div className={styles.connectionBadge} data-state={state} role="status">
      <i />
      <span>{state === "connected" ? (recovered ? "Live · aggiornamenti recuperati" : "Live · connesso") : state === "offline" ? "Offline · ultimo dato ricevuto" : "Live · riconnessione"}</span>
    </div>
  );
}

export function RealtimeLiveGame({ initialMatch, teams, courts, updatedAt }: { initialMatch: Match; teams: Team[]; courts: Court[]; updatedAt: string }) {
  const { match, connection, recovered } = useLiveMatch(initialMatch);
  return <div className={styles.realtimeFrame}><ConnectionBadge recovered={recovered} state={connection} /><LiveGame courts={courts} match={match} teams={teams} updatedAt={updatedAt} /></div>;
}

export function RealtimeBroadcastMatch({ initialMatch, teams, groups, courts, showDetailLink = false }: { initialMatch: Match; teams: Team[]; groups: Group[]; courts: Court[]; showDetailLink?: boolean }) {
  const { match, connection, recovered } = useLiveMatch(initialMatch);
  return <div className={styles.realtimeFrame}><ConnectionBadge recovered={recovered} state={connection} /><BroadcastMatch courts={courts} groups={groups} match={match} showDetailLink={showDetailLink} teams={teams} /></div>;
}
