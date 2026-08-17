import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";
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

interface MatchCardProps {
  match: Match;
  teams: Team[];
  groups: Group[];
  courts: Court[];
  compact?: boolean;
}

export function MatchCard({ match, teams, groups, courts, compact = false }: MatchCardProps) {
  const homeParticipant = getParticipant(match, "home");
  const awayParticipant = getParticipant(match, "away");
  const home = findTeam(teams, homeParticipant.teamId);
  const away = findTeam(teams, awayParticipant.teamId);
  const group = match.groupId ? groups.find((candidate) => candidate.id === match.groupId) : undefined;
  const court = findCourt(courts, match.courtId);
  const hasScore = match.status === "live" || match.status === "paused" || match.status === "overtime" || match.status === "finished";

  return (
    <Link className={`${styles.matchCard} ${compact ? styles.matchCardCompact : ""}`} href={`/matches/${match.id}`} data-status={match.status}>
      <div className={styles.matchCardMeta}>
        <span className={styles.statusTag}>{matchStatusLabel(match.status)}</span>
        <time>{formatMatchTime(match.scheduledAt)}</time>
        <span>{group?.name ?? match.roundLabel}</span>
        <span>{court.name}</span>
      </div>
      <div className={styles.matchCardTeams}>
        <div><i style={{ "--team-color": home.primaryColor } as React.CSSProperties}>{home.mark}</i><strong>{home.name}</strong></div>
        <span>{hasScore ? homeParticipant.score : "—"}</span>
        <div><i style={{ "--team-color": away.primaryColor } as React.CSSProperties}>{away.mark}</i><strong>{away.name}</strong></div>
        <span>{hasScore ? awayParticipant.score : "—"}</span>
      </div>
      <span className={styles.matchCardAction}>Match center <ArrowRightIcon /></span>
    </Link>
  );
}
