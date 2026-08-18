"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getActiveRound, getCurrentAndNextShooter, getRoundLeaderboard } from "@/lib/shooting/rules";
import type { ShootingPublicFeed } from "@/lib/shooting/types";
import { shouldRefetchShootingContest } from "@/lib/shooting/recovery";
import { createPublicSupabaseBrowserClient, subscribeToShootingContestUpdates } from "@/lib/supabase/realtime";
import { isDegradedChannelStatus, shouldRecoverOnChannelStatus } from "@/lib/realtime/recovery";
import styles from "./shooting-contest.module.css";

type ConnectionState = "static" | "connecting" | "live" | "reconnecting" | "offline";

function statusCopy(status: string, round?: string) {
  if (status === "live") return round ?? "LIVE";
  if (status === "review") return "RESULTS UNDER REVIEW";
  if (status === "complete") return "FINAL";
  if (status === "cancelled") return "CANCELLED";
  return "UP NEXT";
}

function WinnerStage({ feed }: { feed: NonNullable<ShootingPublicFeed["featured"]> }) {
  if (!feed.winner) return null;
  return (
    <section className={styles.winnerStage} aria-labelledby="winner-title">
      <div className={styles.winnerRings} aria-hidden="true"><i /><i /><i /></div>
      <span>MOVIFEST 2K26</span>
      <h2 id="winner-title">3PT<br /><i>champion.</i></h2>
      <div><strong>{feed.winner.displayName}</strong><p>{feed.winner.teamName ?? "Guest shooter"}</p></div>
      <b>{feed.winner.score ?? "—"}<small>PTS</small></b>
    </section>
  );
}

export function ShootingContestExperience({ initialFeed, realtimeEnabled }: { initialFeed: ShootingPublicFeed; realtimeEnabled: boolean }) {
  const [feed, setFeed] = useState(initialFeed);
  const [connection, setConnection] = useState<ConnectionState>(realtimeEnabled ? "connecting" : "static");
  const [error, setError] = useState("");
  const featured = feed.featured;
  const defaultRoundId = featured ? getActiveRound(featured)?.id : undefined;
  const [roundSelection, setRoundSelection] = useState({ roundId: defaultRoundId, activeRoundId: featured?.contest.activeRoundId });
  const contestId = featured?.contest.id;
  const tournamentId = featured?.contest.tournamentId;
  const contestVersion = featured?.contest.version;
  const activeRoundId = featured?.contest.activeRoundId;
  const selectedRoundId = roundSelection.activeRoundId === activeRoundId
    ? roundSelection.roundId
    : activeRoundId ?? defaultRoundId;

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/contests/3pt", { cache: "no-store" });
      const payload = await response.json() as { feed?: ShootingPublicFeed; error?: string };
      if (!response.ok || !payload.feed) throw new Error(payload.error ?? "Feed unavailable");
      setFeed(payload.feed);
      setError("");
    } catch {
      setError("Live refresh interrupted. Showing the last confirmed contest state.");
    }
  }, []);

  useEffect(() => {
    if (!realtimeEnabled || !contestId || !tournamentId || contestVersion === undefined) return;
    const client = createPublicSupabaseBrowserClient();
    const subscription = subscribeToShootingContestUpdates({
      client,
      tournamentId,
      contestId,
      onChange: (row) => {
        if (shouldRefetchShootingContest(contestVersion, row.revision)) void refresh();
      },
      onStatus: (status) => {
        if (shouldRecoverOnChannelStatus(status)) {
          setConnection("live");
          void refresh();
        } else if (isDegradedChannelStatus(status)) setConnection(navigator.onLine ? "reconnecting" : "offline");
      },
    });
    const onOnline = () => { setConnection("reconnecting"); void refresh(); };
    const onOffline = () => setConnection("offline");
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      void subscription.unsubscribe();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [contestId, tournamentId, contestVersion, realtimeEnabled, refresh]);

  const selectedRound = featured?.rounds.find((round) => round.id === selectedRoundId) ?? (featured ? getActiveRound(featured) : undefined);
  const rankings = useMemo(() => featured && selectedRound ? getRoundLeaderboard(featured, selectedRound.id) : [], [featured, selectedRound]);
  const shooters = featured ? getCurrentAndNextShooter(featured) : { current: undefined, next: undefined };
  const currentRun = featured?.runs.find((run) => run.id === featured.contest.currentRunId);
  const leader = rankings.find((row) => row.primaryScore !== undefined);

  if (!featured) {
    return (
      <main className={styles.page} id="main-content">
        <section className={styles.emptyState}><span>3PT CONTEST / PROGRAM</span><h1>Next shot<br />not called.</h1><p>No public contest is configured yet. Check the MOVIFEST program again closer to event time.</p></section>
      </main>
    );
  }

  return (
    <main className={styles.page} id="main-content">
      <section className={styles.hero} aria-labelledby="three-point-title">
        <div className={styles.courtMark} aria-hidden="true"><i /><span>3</span></div>
        <div className={styles.heroTop}><span>MOVIFEST SIDE EVENT / 03 SEP 2026</span><span>Revision {String(featured.contest.version).padStart(3, "0")}</span></div>
        <div className={styles.heroTitle}><span>SHOOT / SCORE / SURVIVE</span><h1 id="three-point-title">3PT<br /><i>contest.</i></h1></div>
        <div className={styles.stateLockup} data-state={featured.contest.status}>
          <span>{statusCopy(featured.contest.status, selectedRound?.label)}</span>
          <strong>{new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(featured.contest.scheduledAt))}</strong>
          <small>{selectedRound ? `${selectedRound.name} · ${selectedRound.scoringMode === "simple" ? "official total" : "station detail"}` : "Schedule pending"}</small>
        </div>
      </section>

      <div className={styles.connection} data-state={connection}><span aria-hidden="true" />{connection === "live" ? "Live updates connected" : connection === "offline" ? "Offline · last confirmed state" : connection === "reconnecting" ? "Recovering official state" : connection === "static" ? "Demo feed" : "Connecting live updates"}</div>
      {error ? <p className={styles.recoveryNotice} role="status">{error}</p> : null}

      {featured.contest.status === "complete" ? <WinnerStage feed={featured} /> : (
        <section className={styles.liveStage} aria-labelledby="now-shooting-title">
          <div className={styles.liveLabel}><i /><span>{featured.contest.status === "live" ? "LIVE ON COURT" : "CONTEST DESK"}</span></div>
          <div className={styles.shooterBlock}>
            <span id="now-shooting-title">{shooters.current ? "NOW SHOOTING" : featured.contest.status === "review" ? "ROUND COMPLETE" : "UP NEXT"}</span>
            <h2>{shooters.current?.displayName ?? shooters.next?.displayName ?? "SHOOTER ORDER PENDING"}</h2>
            <p>{shooters.current?.teamName ?? shooters.next?.teamName ?? "Official call from the contest desk"}</p>
          </div>
          <div className={styles.currentScore}><span>{currentRun?.runType === "tie_break" ? "SHOOT-OFF" : currentRun ? "CURRENT RUN" : "SCORE"}</span><strong>{currentRun?.score ?? "—"}</strong><small>PTS</small></div>
          <div className={styles.liveContext}>
            <div><span>CURRENT LEADER</span><strong>{leader ? `${leader.participant.displayName} · ${leader.primaryScore}` : "No score yet"}</strong></div>
            <div><span>NEXT</span><strong>{shooters.next?.displayName ?? "Round review"}</strong></div>
          </div>
        </section>
      )}

      <section className={styles.leaderboard} aria-labelledby="leaderboard-title">
        <header><div><span>OFFICIAL ORDER</span><h2 id="leaderboard-title">Leaderboard.</h2></div><div className={styles.roundTabs} role="group" aria-label="Contest round"><span>ROUND</span>{featured.rounds.map((round) => <button aria-pressed={round.id === selectedRound?.id} key={round.id} onClick={() => setRoundSelection({ roundId: round.id, activeRoundId })} type="button">{round.label}</button>)}</div></header>
        {rankings.length ? <ol>{rankings.map((row, index) => {
          const state = row.runStatus === "live" ? "live" : row.entry.qualificationState;
          const qualificationLine = selectedRound?.advancingCount && index === selectedRound.advancingCount - 1;
          return <li className={qualificationLine ? styles.qualificationLine : undefined} data-state={state} key={row.entry.id}><b>{row.rank ? (row.isTied ? `T${String(row.rank).padStart(2, "0")}` : String(row.rank).padStart(2, "0")) : "—"}</b><div><strong>{row.participant.displayName}</strong><small>{row.participant.teamName ?? "Guest shooter"}</small></div><span>{state === "waiting" && row.isTied ? "TIED" : state}</span><em>{row.primaryScore ?? (row.runStatus === "live" ? "LIVE" : "—")}</em>{qualificationLine ? <i>QUALIFICATION LINE</i> : null}</li>;
        })}</ol> : <div className={styles.noRuns}><strong>No shooters in this round.</strong><p>The start list will appear after Director confirmation.</p></div>}
      </section>

      <section className={styles.roster} aria-labelledby="shooters-title"><div><span>START LIST</span><h2 id="shooters-title">Every shooter.</h2><p>Registered 3v3 players keep their team identity. A guest entry is clearly marked and receives no player or staff access.</p></div><ol>{featured.participants.map((participant) => <li key={participant.id}><b>{String(participant.sortOrder).padStart(2, "0")}</b><strong>{participant.displayName}</strong><span>{participant.teamShortName ?? (participant.isGuest ? "GUEST" : "—")}</span></li>)}</ol></section>

      {feed.upcoming.length || feed.archive.length ? <section className={styles.program} aria-labelledby="contest-program-title"><header><span>MOVIFEST PROGRAM</span><h2 id="contest-program-title">Same court.<br />Next signal.</h2></header><div>{feed.upcoming.map((contest) => <article key={contest.contestId}><span>UP NEXT</span><time>{new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(contest.scheduledAt))}</time><strong>{contest.name}</strong></article>)}{feed.archive.map((contest) => <article data-final key={contest.contestId}><span>FINAL / REHEARSAL</span><time>{contest.winner?.score ?? "—"}</time><strong>{contest.winner?.displayName ?? contest.name}</strong><small>{contest.winner?.teamName}</small></article>)}</div></section> : null}
    </main>
  );
}
