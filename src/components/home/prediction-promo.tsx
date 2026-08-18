"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRightIcon } from "@/components/ui/icons";
import type { Match, Team } from "@/lib/domain/tournament";
import { findTeam, formatMatchTime, getParticipant } from "@/lib/domain/tournament";
import type { PredictionPublicFeed } from "@/lib/predictions/types";
import { createPublicSupabaseBrowserClient, subscribeToTournamentMatchState } from "@/lib/supabase/realtime";
import styles from "./prediction-promo.module.css";

export function PredictionPromo({ initialFeed, matches, teams, tournamentId }: { initialFeed?: PredictionPublicFeed; matches: Match[]; teams: Team[]; tournamentId: string }) {
  const [feed, setFeed] = useState(initialFeed);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/predictions/feed", { cache: "no-store" });
      const payload = await response.json() as { feed?: PredictionPublicFeed };
      if (response.ok && payload.feed) setFeed(payload.feed);
    } catch {
      // The promotion is optional; core live/schedule content remains available.
    }
  }, []);

  useEffect(() => {
    if (initialFeed) return;
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [initialFeed, refresh]);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return;
    const subscription = subscribeToTournamentMatchState({
      client: createPublicSupabaseBrowserClient(),
      tournamentId,
      onChange: () => void refresh(),
      onStatus: (status) => { if (status === "SUBSCRIBED") void refresh(); },
    });
    return () => { void subscription.unsubscribe(); };
  }, [refresh, tournamentId]);

  if (!feed) return <section className={styles.loadingPromo} aria-label="Pick'em loading"><span>PICK’EM / READING THE BOARD</span></section>;
  const openState = feed.matches.find((state) => state.availability === "open");
  const match = matches.find((candidate) => candidate.id === openState?.matchId);
  const leader = feed.leaderboard[0];
  if (!match && !leader) return null;
  const home = match ? findTeam(teams, getParticipant(match, "home").teamId) : undefined;
  const away = match ? findTeam(teams, getParticipant(match, "away").teamId) : undefined;
  return (
    <section className={styles.promo} aria-labelledby="home-pick-title">
      <div className={styles.label}><span>FREE PLAYER GAME</span><strong>PICK’EM / 07</strong></div>
      <div className={styles.main}>
        <span>{match ? `OPEN UNTIL TIP-OFF · ${formatMatchTime(match.scheduledAt)}` : "GLOBAL LEADERBOARD"}</span>
        <h2 id="home-pick-title">{match && home && away ? <>Pick the next<br /><em>{home.shortName} <i>vs</i> {away.shortName}</em></> : <>Read the game.<br /><em>Lead the street.</em></>}</h2>
        <Link href="/predictions">Apri Pick’em <ArrowRightIcon /></Link>
      </div>
      <div className={styles.leader}>
        <span>BOARD LEADER</span>
        {leader ? <><strong>{leader.displayName}</strong><small>{leader.teamShortName} · {leader.score} PTS</small></> : <><strong>First pick.</strong><small>Board waiting</small></>}
      </div>
    </section>
  );
}
