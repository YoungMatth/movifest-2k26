import Link from "next/link";
import { MatchClock } from "@/components/tournament/match-clock";
import { ArrowRightIcon } from "@/components/ui/icons";
import {
  findCourt,
  findTeam,
  formatMatchTime,
  getParticipant,
  type Court,
  type Match,
  type Team,
} from "@/lib/domain/tournament";
import styles from "./event-status-bar.module.css";

interface EventStatusBarProps {
  liveMatch?: Match;
  nextMatch?: Match;
  teams: Team[];
  courts: Court[];
}

export function EventStatusBar({ liveMatch, nextMatch, teams, courts }: EventStatusBarProps) {
  const liveHomeParticipant = liveMatch ? getParticipant(liveMatch, "home") : undefined;
  const liveAwayParticipant = liveMatch ? getParticipant(liveMatch, "away") : undefined;
  const nextHomeParticipant = nextMatch ? getParticipant(nextMatch, "home") : undefined;
  const nextAwayParticipant = nextMatch ? getParticipant(nextMatch, "away") : undefined;
  const liveHome = liveHomeParticipant ? findTeam(teams, liveHomeParticipant.teamId) : undefined;
  const liveAway = liveAwayParticipant ? findTeam(teams, liveAwayParticipant.teamId) : undefined;
  const nextHome = nextHomeParticipant ? findTeam(teams, nextHomeParticipant.teamId) : undefined;
  const nextAway = nextAwayParticipant ? findTeam(teams, nextAwayParticipant.teamId) : undefined;

  return (
    <section className={styles.bar} aria-label="Stato corrente del torneo">
      <Link className={styles.liveItem} href="/live">
        <span className={styles.statusLabel}><i /> Live now</span>
        {liveMatch && liveHome && liveAway ? (
          <strong>
            <span>{liveHome.shortName}</span>
            <b>{liveHomeParticipant?.score}</b>
            <em>—</em>
            <b>{liveAwayParticipant?.score}</b>
            <span>{liveAway.shortName}</span>
          </strong>
        ) : (
          <strong>Campo in pausa</strong>
        )}
        <span className={styles.itemMeta}>
          {liveMatch ? <><MatchClock match={liveMatch} /> · {findCourt(courts, liveMatch.courtId).name}</> : "Prossimo aggiornamento a breve"}
        </span>
        <ArrowRightIcon />
      </Link>

      <Link className={styles.nextItem} href="/matches">
        <span className={styles.nextLabel}>Next up</span>
        {nextMatch && nextHome && nextAway ? (
          <strong>{nextHome.shortName} <em>vs</em> {nextAway.shortName}</strong>
        ) : (
          <strong>Schedule pending</strong>
        )}
        <span className={styles.itemMeta}>
          {nextMatch ? `${formatMatchTime(nextMatch.scheduledAt)} · ${findCourt(courts, nextMatch.courtId).name}` : "Programma in aggiornamento"}
        </span>
        <ArrowRightIcon />
      </Link>
    </section>
  );
}
