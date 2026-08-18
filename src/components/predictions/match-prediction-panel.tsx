"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRightIcon } from "@/components/ui/icons";
import type { Match, Team } from "@/lib/domain/tournament";
import { findTeam, getParticipant } from "@/lib/domain/tournament";
import type { PlayerPredictionFeed, PredictionPublicFeed } from "@/lib/predictions/types";
import { isPlayerPredictionFeed } from "@/lib/predictions/types";
import styles from "./match-prediction-panel.module.css";

export function MatchPredictionPanel({ initialFeed, match, teams }: {
  initialFeed: PredictionPublicFeed | PlayerPredictionFeed;
  match: Match;
  teams: Team[];
}) {
  const [feed, setFeed] = useState(initialFeed);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const configured = feed.matches.find((candidate) => candidate.matchId === match.id);
  if (!configured) return null;
  const playerFeed = isPlayerPredictionFeed(feed) ? feed : undefined;
  const pick = playerFeed?.picks.find((candidate) => candidate.matchId === match.id);
  const home = findTeam(teams, getParticipant(match, "home").teamId);
  const away = findTeam(teams, getParticipant(match, "away").teamId);
  const matchStarted = !["scheduled", "ready"].includes(match.status);
  const availability = match.status === "cancelled" ? "cancelled" : matchStarted ? "locked" : configured.availability;

  async function choose(teamId: string, teamName: string) {
    setBusy(true); setNotice(undefined);
    try {
      const response = await fetch("/api/predictions/picks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId: match.id, teamId }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Pick non salvato.");
      const refreshed = await fetch("/api/predictions/feed", { cache: "no-store" });
      const payload = await refreshed.json() as { feed?: PredictionPublicFeed | PlayerPredictionFeed };
      if (payload.feed) setFeed(payload.feed);
      setNotice(`YOUR PICK · ${teamName}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Pick non salvato.");
    } finally { setBusy(false); }
  }

  return (
    <section className={styles.panel} data-status={pick?.status ?? availability} aria-labelledby="match-pick-title">
      <div className={styles.copy}>
        <span>PICK’EM / MATCH ACTION</span>
        <h2 id="match-pick-title">{availability === "open" ? "Make your pick." : pick?.status === "correct" ? "Called it." : pick?.status === "wrong" ? "Next read." : availability === "cancelled" ? "Pick cancelled." : "Pick locked."}</h2>
        <p>{availability === "open" ? "Scegli chi vince prima del via ufficiale." : pick ? `La tua scelta: ${findTeam(teams, pick.selectedTeamId).name}.` : "La finestra per questo match è chiusa."}</p>
      </div>
      {availability === "open" && playerFeed ? (
        <div className={styles.choices}>
          {[home, away].map((team) => <button aria-pressed={pick?.selectedTeamId === team.id} data-selected={pick?.selectedTeamId === team.id || undefined} disabled={busy} key={team.id} onClick={() => void choose(team.id, team.name)} type="button"><span>{team.mark}</span><strong>{team.name}</strong><small>{pick?.selectedTeamId === team.id ? "YOUR PICK ✓" : "CHOOSE"}</small></button>)}
        </div>
      ) : availability === "open" ? <Link className={styles.accessLink} href="/predictions#player-access">Player code → Make your pick <ArrowRightIcon /></Link> : <strong className={styles.lockState}>{pick ? `YOUR PICK / ${findTeam(teams, pick.selectedTeamId).shortName}` : "PICK WINDOW CLOSED"}</strong>}
      <p className={styles.notice} aria-live="polite">{notice ?? " "}</p>
    </section>
  );
}
