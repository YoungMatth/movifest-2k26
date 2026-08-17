import type { Match, MatchStatus, Standing } from "@/lib/domain/tournament";
import { getParticipant } from "@/lib/domain/tournament";

export type MatchDecision =
  | { state: "continue" }
  | { state: "overtime"; reason: "regulation_tie" }
  | { state: "finished"; winnerTeamId?: string; reason: "target_score" | "regulation_time" | "overtime_target" | "cancelled" };

export function deriveVisibleClockSeconds(match: Pick<Match, "status" | "timing">, nowMs = Date.now()): number | null {
  if (match.status === "overtime") return null;
  if (match.status !== "live" || !match.timing.clockUpdatedAt) return Math.max(match.timing.remainingSeconds, 0);

  const startedAtMs = match.timing.startedAt ? new Date(match.timing.startedAt).getTime() : Number.NaN;
  if (Number.isFinite(startedAtMs) && nowMs < startedAtMs) return Math.max(match.timing.remainingSeconds, 0);

  const updatedAtMs = new Date(match.timing.clockUpdatedAt).getTime();
  const elapsedSeconds = Number.isFinite(updatedAtMs) ? Math.max(Math.floor((nowMs - updatedAtMs) / 1000), 0) : 0;
  return Math.max(match.timing.remainingSeconds - elapsedSeconds, 0);
}

export function evaluateMatch(match: Match): MatchDecision {
  const home = getParticipant(match, "home");
  const away = getParticipant(match, "away");

  if (match.status === "cancelled") return { state: "finished", reason: "cancelled" };
  if (match.status === "finished") {
    return {
      state: "finished",
      winnerTeamId: match.winnerTeamId,
      reason: match.timing.overtimeStartedAt ? "overtime_target" : home.score >= match.targetScore || away.score >= match.targetScore ? "target_score" : "regulation_time",
    };
  }

  if (match.status === "overtime") {
    if (home.overtimePoints >= 2 && home.overtimePoints > away.overtimePoints) {
      return { state: "finished", winnerTeamId: home.teamId, reason: "overtime_target" };
    }
    if (away.overtimePoints >= 2 && away.overtimePoints > home.overtimePoints) {
      return { state: "finished", winnerTeamId: away.teamId, reason: "overtime_target" };
    }
    return { state: "continue" };
  }

  if (home.score >= match.targetScore && home.score > away.score) {
    return { state: "finished", winnerTeamId: home.teamId, reason: "target_score" };
  }
  if (away.score >= match.targetScore && away.score > home.score) {
    return { state: "finished", winnerTeamId: away.teamId, reason: "target_score" };
  }

  if (match.timing.remainingSeconds <= 0) {
    if (home.score === away.score) return { state: "overtime", reason: "regulation_tie" };
    return {
      state: "finished",
      winnerTeamId: home.score > away.score ? home.teamId : away.teamId,
      reason: "regulation_time",
    };
  }
  return { state: "continue" };
}

export function hasRegulationEnded(match: Match): boolean {
  return evaluateMatch(match).state !== "continue";
}

interface CalculateStandingsInput {
  groupId: string;
  teamIds: string[];
  matches: Match[];
  drawOrder?: string[];
}

interface MutableStanding extends Omit<Standing, "rank"> {
  headToHeadWins: number;
}

export function calculateGroupStandings({ groupId, teamIds, matches, drawOrder = teamIds }: CalculateStandingsInput): Standing[] {
  const uniqueTeamIds = [...new Set(teamIds)];
  const rows = new Map<string, MutableStanding>(uniqueTeamIds.map((teamId) => [teamId, {
    groupId,
    teamId,
    played: 0,
    wins: 0,
    losses: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    pointDifference: 0,
    form: [],
    headToHeadWins: 0,
  }]));

  const officialMatches = matches
    .filter((match) => match.groupId === groupId && match.status === "finished")
    .sort((first, second) => new Date(first.scheduledAt).getTime() - new Date(second.scheduledAt).getTime());

  for (const match of officialMatches) {
    const home = getParticipant(match, "home");
    const away = getParticipant(match, "away");
    const homeRow = rows.get(home.teamId);
    const awayRow = rows.get(away.teamId);
    if (!homeRow || !awayRow || home.score === away.score) continue;

    homeRow.played += 1;
    awayRow.played += 1;
    homeRow.pointsFor += home.score;
    homeRow.pointsAgainst += away.score;
    awayRow.pointsFor += away.score;
    awayRow.pointsAgainst += home.score;

    const homeWon = match.winnerTeamId ? match.winnerTeamId === home.teamId : home.score > away.score;
    const winnerRow = homeWon ? homeRow : awayRow;
    const loserRow = homeWon ? awayRow : homeRow;
    winnerRow.wins += 1;
    loserRow.losses += 1;
    homeRow.form.push(homeWon ? "W" : "L");
    awayRow.form.push(homeWon ? "L" : "W");
  }

  for (const row of rows.values()) {
    row.pointDifference = row.pointsFor - row.pointsAgainst;
    row.form = row.form.slice(-5);
  }

  const winBuckets = new Map<number, MutableStanding[]>();
  for (const row of rows.values()) {
    const bucket = winBuckets.get(row.wins) ?? [];
    bucket.push(row);
    winBuckets.set(row.wins, bucket);
  }

  const sorted: MutableStanding[] = [];
  for (const wins of [...winBuckets.keys()].sort((first, second) => second - first)) {
    const bucket = winBuckets.get(wins) ?? [];
    const tiedTeamIds = new Set(bucket.map((row) => row.teamId));
    for (const row of bucket) row.headToHeadWins = 0;

    for (const match of officialMatches) {
      const home = getParticipant(match, "home");
      const away = getParticipant(match, "away");
      if (!tiedTeamIds.has(home.teamId) || !tiedTeamIds.has(away.teamId) || home.score === away.score) continue;
      const winnerId = match.winnerTeamId ?? (home.score > away.score ? home.teamId : away.teamId);
      const winnerRow = bucket.find((row) => row.teamId === winnerId);
      if (winnerRow) winnerRow.headToHeadWins += 1;
    }

    bucket.sort((first, second) =>
      second.headToHeadWins - first.headToHeadWins
      || second.pointDifference - first.pointDifference
      || second.pointsFor - first.pointsFor
      || drawOrder.indexOf(first.teamId) - drawOrder.indexOf(second.teamId)
      || first.teamId.localeCompare(second.teamId),
    );
    sorted.push(...bucket);
  }

  return sorted.map((row, index) => ({
    rank: index + 1,
    groupId: row.groupId,
    teamId: row.teamId,
    played: row.played,
    wins: row.wins,
    losses: row.losses,
    pointsFor: row.pointsFor,
    pointsAgainst: row.pointsAgainst,
    pointDifference: row.pointDifference,
    form: row.form,
  }));
}

export function matchStatusLabel(status: MatchStatus): string {
  const labels: Record<MatchStatus, string> = {
    scheduled: "In programma",
    ready: "Pronta",
    live: "Live",
    paused: "In pausa",
    overtime: "Overtime",
    finished: "Finale",
    cancelled: "Annullata",
  };
  return labels[status];
}
