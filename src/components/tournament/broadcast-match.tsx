import Link from "next/link";
import { ArrowRightIcon, BallIcon } from "@/components/ui/icons";
import { MatchClock } from "@/components/tournament/match-clock";
import {
  findCourt,
  findTeam,
  formatMatchTime,
  getParticipant,
  type Court,
  type Group,
  type Match,
  type Team,
} from "@/lib/domain/tournament";
import { matchStatusLabel } from "@/lib/domain/rules";
import styles from "./tournament.module.css";

interface BroadcastMatchProps {
  match: Match;
  teams: Team[];
  groups: Group[];
  courts: Court[];
  showDetailLink?: boolean;
}

export function BroadcastMatch({ match, teams, groups, courts, showDetailLink = false }: BroadcastMatchProps) {
  const homeParticipant = getParticipant(match, "home");
  const awayParticipant = getParticipant(match, "away");
  const home = findTeam(teams, homeParticipant.teamId);
  const away = findTeam(teams, awayParticipant.teamId);
  const court = findCourt(courts, match.courtId);
  const group = match.groupId ? groups.find((candidate) => candidate.id === match.groupId) : undefined;

  return (
    <article className={styles.broadcast} data-status={match.status} aria-label={`${home.name} ${homeParticipant.score}, ${away.name} ${awayParticipant.score}`}>
      <div className={styles.broadcastTop}>
        <span className={styles.broadcastStatus}><i /> {matchStatusLabel(match.status)}</span>
        <span>{group?.name ?? match.roundLabel}</span>
        <span>{court.name}</span>
        <time>{formatMatchTime(match.scheduledAt)}</time>
      </div>

      <div className={styles.broadcastCourt} aria-hidden="true"><span /><BallIcon /></div>

      <div className={styles.broadcastScore}>
        <div className={styles.broadcastTeam}>
          <i style={{ "--team-color": home.primaryColor } as React.CSSProperties}>{home.mark}</i>
          <span>{home.city}</span>
          <h2>{home.name}</h2>
          <strong data-digits={String(homeParticipant.score).length}>{homeParticipant.score}</strong>
        </div>

        <div className={styles.broadcastClock}>
          <span>{match.status === "overtime" ? "First to +2" : "Game clock"}</span>
          <MatchClock match={match} />
          <small>14s shot clock</small>
        </div>

        <div className={`${styles.broadcastTeam} ${styles.broadcastAway}`}>
          <i style={{ "--team-color": away.primaryColor } as React.CSSProperties}>{away.mark}</i>
          <span>{away.city}</span>
          <h2>{away.name}</h2>
          <strong data-digits={String(awayParticipant.score).length}>{awayParticipant.score}</strong>
        </div>
      </div>

      <div className={styles.broadcastStats}>
        <div><span>Team fouls</span><strong>{homeParticipant.teamFouls}</strong><strong>{awayParticipant.teamFouls}</strong></div>
        <div><span>Timeout</span><strong>{homeParticipant.timeoutsRemaining}</strong><strong>{awayParticipant.timeoutsRemaining}</strong></div>
        <div><span>Possesso</span><strong>{match.possessionTeamId === home.id ? home.shortName : "—"}</strong><strong>{match.possessionTeamId === away.id ? away.shortName : "—"}</strong></div>
      </div>

      <div className={styles.broadcastBottom}>
        <p><span>Ultima azione</span>{match.lastPlay ?? "In attesa dell’aggiornamento ufficiale."}</p>
        {showDetailLink ? <Link href={`/matches/${match.id}`}>Apri match center <ArrowRightIcon /></Link> : <span>9 min / first to 21</span>}
      </div>
    </article>
  );
}
