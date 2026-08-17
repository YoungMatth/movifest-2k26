import Link from "next/link";
import { MatchClock } from "@/components/tournament/match-clock";
import { ArrowRightIcon, BallIcon } from "@/components/ui/icons";
import { findCourt, findTeam, getParticipant, isLiveMatchStatus, type Court, type Match, type Team } from "@/lib/domain/tournament";
import { formatEventSyncTime } from "@/lib/config/event";
import { matchStatusLabel } from "@/lib/domain/rules";
import styles from "./live-game.module.css";

interface LiveGameProps {
  match: Match;
  teams: Team[];
  courts: Court[];
  updatedAt: string;
}

export function LiveGame({ match, teams, courts, updatedAt }: LiveGameProps) {
  const homeParticipant = getParticipant(match, "home");
  const awayParticipant = getParticipant(match, "away");
  const home = findTeam(teams, homeParticipant.teamId);
  const away = findTeam(teams, awayParticipant.teamId);
  const court = findCourt(courts, match.courtId);
  const updatedTime = formatEventSyncTime(updatedAt);
  const isActive = isLiveMatchStatus(match.status);
  const stateLabel = matchStatusLabel(match.status);
  const possession = match.possessionTeamId === home.id ? home.shortName : match.possessionTeamId === away.id ? away.shortName : "—";
  const accessibleState = match.status === "finished" ? "Risultato finale" : isActive ? "Partita live" : "Partita";

  return (
    <article className={styles.board} data-status={match.status} aria-label={`${accessibleState}: ${home.name} ${homeParticipant.score}, ${away.name} ${awayParticipant.score}`}>
      <div className={styles.topline}>
        <div className={styles.liveFlag} data-active={isActive}>
          <span className={styles.pulse} /> {stateLabel}
        </div>
        <span>{match.roundLabel}</span>
        <span>{court.name}</span>
      </div>

      <div className={styles.scoreArea}>
        <div className={styles.courtMark} aria-hidden="true">
          <span />
          <span />
          <BallIcon />
        </div>

        <div className={styles.team}>
          <span className={styles.teamMark} style={{ "--team-color": home.primaryColor } as React.CSSProperties}>
            {home.mark}
          </span>
          <div>
            <span className={styles.city}>{home.city}</span>
            <h3>{home.name}</h3>
          </div>
        </div>
        <div className={styles.score}>{homeParticipant.score}</div>

        <div className={styles.centerRail}>
          <span className={styles.clockLabel}>Game clock</span>
          <MatchClock className={styles.clock} match={match} />
          <span className={styles.target}>First to {match.targetScore}</span>
        </div>

        <div className={`${styles.team} ${styles.awayTeam}`}>
          <span className={styles.teamMark} style={{ "--team-color": away.primaryColor } as React.CSSProperties}>
            {away.mark}
          </span>
          <div>
            <span className={styles.city}>{away.city}</span>
            <h3>{away.name}</h3>
          </div>
        </div>
        <div className={`${styles.score} ${styles.awayScore}`}>{awayParticipant.score}</div>
      </div>

      <div className={styles.bottomline}>
        <div className={styles.possession}>
          <span className={styles.ballDot} />
          Possesso {possession}
        </div>
        <p><span>Ultima azione</span> {match.lastPlay ?? "In attesa di aggiornamenti"}</p>
        <span className={styles.sync}>Sync {updatedTime}</span>
        <Link className={styles.matchLink} href={`/matches/${match.id}`}>
          Match center <ArrowRightIcon />
        </Link>
      </div>
    </article>
  );
}

export function LiveGameEmpty() {
  return (
    <div className={styles.empty} role="status">
      <BallIcon />
      <p><strong>Il campo è in pausa.</strong> La prossima partita live apparirà qui.</p>
    </div>
  );
}
