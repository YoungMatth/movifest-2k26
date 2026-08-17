import Link from "next/link";
import { findCourt, findTeam, formatMatchTime, getParticipant, isUpcomingMatchStatus, type Court, type Match, type Team } from "@/lib/domain/tournament";
import { matchStatusLabel } from "@/lib/domain/rules";
import styles from "./match-rail.module.css";

export function MatchRail({ matches, teams, courts }: { matches: Match[]; teams: Team[]; courts: Court[] }) {
  if (matches.length === 0) {
    return <p className={styles.empty} role="status">Programma in aggiornamento. Torna tra poco.</p>;
  }

  return (
    <div className={styles.viewport}>
      <div className={styles.rail}>
        {matches.map((match, index) => {
          const homeParticipant = getParticipant(match, "home");
          const awayParticipant = getParticipant(match, "away");
          const home = findTeam(teams, homeParticipant.teamId);
          const away = findTeam(teams, awayParticipant.teamId);
          const court = findCourt(courts, match.courtId);

          return (
            <Link
              className={styles.match}
              data-status={match.status}
              href={`/matches/${match.id}`}
              key={match.id}
              aria-label={`${home.name} contro ${away.name}, ${matchStatusLabel(match.status)}`}
            >
              <div className={styles.index}>/{String(index + 1).padStart(2, "0")}</div>
              <div className={styles.meta}>
                <span>{matchStatusLabel(match.status)}</span>
                <time dateTime={match.scheduledAt}>{formatMatchTime(match.scheduledAt)}</time>
                <span>{court.name}</span>
              </div>
              <div className={styles.teams}>
                <p><span>{home.mark}</span><strong>{home.name}</strong><b>{isUpcomingMatchStatus(match.status) ? "—" : homeParticipant.score}</b></p>
                <p><span>{away.mark}</span><strong>{away.name}</strong><b>{isUpcomingMatchStatus(match.status) ? "—" : awayParticipant.score}</b></p>
              </div>
              <div className={styles.round}>{match.roundLabel}</div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
