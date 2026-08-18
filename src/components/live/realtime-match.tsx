"use client";

import { useCallback, useEffect, useState } from "react";
import { LiveGame } from "@/components/live/live-game";
import { EventStatusBar } from "@/components/home/event-status-bar";
import { BroadcastMatch } from "@/components/tournament/broadcast-match";
import { PageHero } from "@/components/tournament/page-hero";
import { MatchPredictionPanel } from "@/components/predictions/match-prediction-panel";
import type { Court, Group, Match, Team } from "@/lib/domain/tournament";
import { findCourt, findTeam, formatMatchTime, getParticipant, isLiveMatchStatus } from "@/lib/domain/tournament";
import { matchStatusLabel } from "@/lib/domain/rules";
import { classifyRevision, isDegradedChannelStatus, shouldRecoverOnChannelStatus } from "@/lib/realtime/recovery";
import { createPublicSupabaseBrowserClient, subscribeToTournamentMatchState } from "@/lib/supabase/realtime";
import type { PlayerPredictionFeed, PredictionPublicFeed } from "@/lib/predictions/types";
import publicPageStyles from "@/app/public-pages.module.css";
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
      client: createPublicSupabaseBrowserClient(),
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

function ConnectionBadge({ state, recovered, matchStatus }: { state: PublicConnection; recovered: boolean; matchStatus: Match["status"] }) {
  if (state === "static") return null;
  const connectedLabel = matchStatus === "finished"
    ? "Finale · sincronizzato"
    : isLiveMatchStatus(matchStatus)
      ? recovered ? "Live · aggiornamenti recuperati" : "Live · connesso"
      : "Feed · connesso";
  return (
    <div className={styles.connectionBadge} data-state={state} role="status">
      <i />
      <span>{state === "connected" ? connectedLabel : state === "offline" ? "Offline · ultimo dato ricevuto" : "Feed · riconnessione"}</span>
    </div>
  );
}

export function RealtimeLiveGame({ initialMatch, teams, courts, updatedAt }: { initialMatch: Match; teams: Team[]; courts: Court[]; updatedAt: string }) {
  const { match, connection, recovered } = useLiveMatch(initialMatch);
  return <div className={styles.realtimeFrame}><ConnectionBadge matchStatus={match.status} recovered={recovered} state={connection} /><LiveGame courts={courts} match={match} teams={teams} updatedAt={updatedAt} /></div>;
}

export function RealtimeBroadcastMatch({ initialMatch, teams, groups, courts, showDetailLink = false }: { initialMatch: Match; teams: Team[]; groups: Group[]; courts: Court[]; showDetailLink?: boolean }) {
  const { match, connection, recovered } = useLiveMatch(initialMatch);
  return <div className={styles.realtimeFrame}><ConnectionBadge matchStatus={match.status} recovered={recovered} state={connection} /><BroadcastMatch courts={courts} groups={groups} match={match} showDetailLink={showDetailLink} teams={teams} /></div>;
}

export function RealtimeMatchDetail({
  initialMatch,
  teams,
  groups,
  courts,
  predictionFeed,
}: {
  initialMatch: Match;
  teams: Team[];
  groups: Group[];
  courts: Court[];
  predictionFeed?: PredictionPublicFeed | PlayerPredictionFeed;
}) {
  const { match, connection, recovered } = useLiveMatch(initialMatch);
  const homeParticipant = getParticipant(match, "home");
  const awayParticipant = getParticipant(match, "away");
  const home = findTeam(teams, homeParticipant.teamId);
  const away = findTeam(teams, awayParticipant.teamId);
  const court = findCourt(courts, match.courtId);
  const group = match.groupId ? groups.find((candidate) => candidate.id === match.groupId) : undefined;
  const intro = match.status === "finished"
    ? `Finale ufficiale: ${home.name} ${homeParticipant.score}, ${away.name} ${awayParticipant.score}.`
    : match.status === "scheduled" || match.status === "ready"
      ? `Tip-off previsto alle ${formatMatchTime(match.scheduledAt)} su ${court.name}.`
      : "Punteggio, clock e stato operativo dalla superficie live del torneo.";

  return (
    <>
      <PageHero
        backHref="/matches"
        backLabel="Tutti i match"
        index="02"
        intro={intro}
        kicker={`${home.shortName} / ${away.shortName}`}
        signal={matchStatusLabel(match.status)}
        title={`${home.shortName} vs ${away.shortName}`}
      />

      <section className={publicPageStyles.darkSection} aria-label="Match center">
        <div className={styles.realtimeFrame}>
          <ConnectionBadge matchStatus={match.status} recovered={recovered} state={connection} />
          <BroadcastMatch courts={courts} groups={groups} match={match} teams={teams} />
        </div>
      </section>

      {predictionFeed ? <MatchPredictionPanel initialFeed={predictionFeed} match={match} teams={teams} /> : null}

      <section className={publicPageStyles.paperSection} aria-labelledby="match-context-title">
        <div className={publicPageStyles.sectionIntro}>
          <span>Competition context</span>
          <h2 id="match-context-title">Dentro il match.</h2>
          <p>Stato e risultato sono ufficiali solo quando pubblicati. Il cronometro live è derivato dall’ultimo aggiornamento autorevole.</p>
        </div>
        <div className={publicPageStyles.contextGrid}>
          <div><span>Stage / group</span><strong>{group?.name ?? match.roundLabel}</strong></div>
          <div><span>Court</span><strong>{court.name}</strong></div>
          <div><span>Scheduled</span><strong>{formatMatchTime(match.scheduledAt)}</strong></div>
          <div><span>Winner</span><strong>{match.winnerTeamId ? findTeam(teams, match.winnerTeamId).shortName : "—"}</strong></div>
        </div>
      </section>
    </>
  );
}

export function RealtimeEventStatusBar({
  initialLiveMatch, nextMatch, teams, courts,
}: {
  initialLiveMatch?: Match;
  nextMatch?: Match;
  teams: Team[];
  courts: Court[];
}) {
  if (!initialLiveMatch) return <EventStatusBar courts={courts} nextMatch={nextMatch} teams={teams} />;
  return <TrackedEventStatusBar courts={courts} initialLiveMatch={initialLiveMatch} nextMatch={nextMatch} teams={teams} />;
}

function TrackedEventStatusBar({
  initialLiveMatch, nextMatch, teams, courts,
}: {
  initialLiveMatch: Match;
  nextMatch?: Match;
  teams: Team[];
  courts: Court[];
}) {
  const { match } = useLiveMatch(initialLiveMatch);
  return <EventStatusBar courts={courts} liveMatch={isLiveMatchStatus(match.status) ? match : undefined} nextMatch={nextMatch} teams={teams} />;
}
