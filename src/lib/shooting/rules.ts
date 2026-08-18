import type {
  DetailedScoringConfig,
  ShootingContestFeed,
  ShootingRankingRow,
  ShootingRoundEntry,
  ShootingScoreBreakdown,
} from "@/lib/shooting/types";

export class ShootingRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShootingRuleError";
  }
}

export function calculateDetailedScore(config: DetailedScoringConfig, breakdown: ShootingScoreBreakdown): number {
  if (breakdown.units.length !== config.units.length) throw new ShootingRuleError("Every configured scoring unit is required.");
  const resultById = new Map(breakdown.units.map((unit) => [unit.id, unit]));
  return config.units.reduce((total, unit) => {
    const result = resultById.get(unit.id);
    if (!result || !Number.isInteger(result.made) || !Number.isInteger(result.bonusMade)) {
      throw new ShootingRuleError(`Missing result for ${unit.label}.`);
    }
    const normalAttempts = unit.attempts - unit.bonusAttempts;
    if (result.made < 0 || result.made > normalAttempts || result.bonusMade < 0 || result.bonusMade > unit.bonusAttempts) {
      throw new ShootingRuleError(`Result for ${unit.label} is outside the configured attempt count.`);
    }
    return total + result.made * unit.pointValue + result.bonusMade * unit.bonusPointValue;
  }, 0);
}

interface WorkingRow {
  entry: ShootingRoundEntry;
  participant: ShootingRankingRow["participant"];
  primaryScore?: number;
  tieBreakScore?: number;
  runStatus: ShootingRankingRow["runStatus"];
  rank?: number;
  isTied: boolean;
  proposedState: ShootingRankingRow["proposedState"];
  tieKey: string;
}

function completedScore(feed: ShootingContestFeed, entryId: string, type: "primary" | "tie_break"): number | undefined {
  return feed.runs
    .filter((run) => run.roundEntryId === entryId && run.runType === type && run.status === "complete" && run.score !== undefined)
    .sort((first, second) => second.sequence - first.sequence)[0]?.score;
}

function runStatus(feed: ShootingContestFeed, entryId: string): WorkingRow["runStatus"] {
  const runs = feed.runs.filter((run) => run.roundEntryId === entryId && run.status !== "void");
  if (runs.some((run) => run.status === "live")) return "live";
  if (runs.some((run) => run.runType === "primary" && run.status === "complete")) return "complete";
  return "waiting";
}

export function getRoundLeaderboard(feed: ShootingContestFeed, roundId: string): ShootingRankingRow[] {
  const entries = feed.entries.filter((entry) => entry.roundId === roundId);
  const rows: WorkingRow[] = entries.map((entry) => {
    const participant = feed.participants.find((candidate) => candidate.id === entry.participantId);
    if (!participant) throw new ShootingRuleError("A round entry has no public participant.");
    return {
      entry,
      participant,
      primaryScore: completedScore(feed, entry.id, "primary"),
      tieBreakScore: completedScore(feed, entry.id, "tie_break"),
      runStatus: runStatus(feed, entry.id),
      isTied: false,
      proposedState: "waiting",
      tieKey: "",
    };
  });

  const scoredGroups = new Map<number, WorkingRow[]>();
  for (const row of rows) {
    if (row.primaryScore === undefined) continue;
    const group = scoredGroups.get(row.primaryScore) ?? [];
    group.push(row);
    scoredGroups.set(row.primaryScore, group);
  }

  for (const [score, group] of scoredGroups) {
    const allHaveTieBreak = group.length > 1 && group.every((row) => row.tieBreakScore !== undefined);
    const allHaveResolution = group.length > 1 && group.every((row) => row.entry.tieResolutionOrder !== undefined);
    for (const row of group) {
      row.tieKey = allHaveTieBreak
        ? `${score}:${row.tieBreakScore}`
        : allHaveResolution
          ? `${score}:resolved:${row.entry.tieResolutionOrder}`
          : `${score}:unresolved`;
    }
  }

  rows.sort((first, second) => {
    if (first.primaryScore === undefined && second.primaryScore === undefined) return first.entry.seedOrder - second.entry.seedOrder;
    if (first.primaryScore === undefined) return 1;
    if (second.primaryScore === undefined) return -1;
    if (first.primaryScore !== second.primaryScore) return second.primaryScore - first.primaryScore;
    const group = scoredGroups.get(first.primaryScore) ?? [];
    if (group.every((row) => row.tieBreakScore !== undefined) && first.tieBreakScore !== second.tieBreakScore) {
      return (second.tieBreakScore ?? 0) - (first.tieBreakScore ?? 0);
    }
    if (group.every((row) => row.entry.tieResolutionOrder !== undefined)) {
      return (first.entry.tieResolutionOrder ?? 0) - (second.entry.tieResolutionOrder ?? 0);
    }
    return first.entry.seedOrder - second.entry.seedOrder;
  });

  let lastKey = "";
  let lastRank = 0;
  rows.forEach((row, index) => {
    if (row.primaryScore === undefined) return;
    if (row.tieKey !== lastKey) {
      lastRank = index + 1;
      lastKey = row.tieKey;
    }
    row.rank = lastRank;
  });
  const tieCounts = rows.reduce((counts, row) => {
    if (row.primaryScore !== undefined) counts.set(row.tieKey, (counts.get(row.tieKey) ?? 0) + 1);
    return counts;
  }, new Map<string, number>());
  for (const row of rows) row.isTied = row.primaryScore !== undefined && (tieCounts.get(row.tieKey) ?? 0) > 1;

  const round = feed.rounds.find((candidate) => candidate.id === roundId);
  const advancing = round?.advancingCount;
  if (advancing && advancing > 0) {
    const scored = rows.filter((row) => row.primaryScore !== undefined);
    const cutoff = scored[advancing - 1];
    for (const row of rows) {
      if (row.primaryScore === undefined) row.proposedState = "waiting";
      else if (!cutoff) row.proposedState = "proposed";
      else if (row.tieKey === cutoff.tieKey && row.isTied) {
        const groupStart = scored.findIndex((candidate) => candidate.tieKey === row.tieKey);
        const groupSize = scored.filter((candidate) => candidate.tieKey === row.tieKey).length;
        row.proposedState = groupStart < advancing && groupStart + groupSize > advancing ? "tied" : groupStart < advancing ? "proposed" : "eliminated";
      } else row.proposedState = (row.rank ?? Number.POSITIVE_INFINITY) <= advancing ? "proposed" : "eliminated";
    }
  }
  return rows;
}

export function getActiveRound(feed: ShootingContestFeed) {
  return feed.rounds.find((round) => round.id === feed.contest.activeRoundId)
    ?? [...feed.rounds].sort((first, second) => second.sequence - first.sequence)[0];
}

export function getCurrentAndNextShooter(feed: ShootingContestFeed) {
  const activeRound = getActiveRound(feed);
  if (!activeRound) return { current: undefined, next: undefined };
  const orderedEntries = feed.entries.filter((entry) => entry.roundId === activeRound.id).sort((first, second) => first.seedOrder - second.seedOrder);
  const currentRun = feed.runs.find((run) => run.id === feed.contest.currentRunId);
  const current = currentRun ? feed.participants.find((participant) => participant.id === currentRun.participantId) : undefined;
  const currentIndex = currentRun ? orderedEntries.findIndex((entry) => entry.id === currentRun.roundEntryId) : -1;
  const nextEntry = orderedEntries.slice(currentIndex + 1).find((entry) => !feed.runs.some((run) => run.roundEntryId === entry.id && run.runType === "primary" && run.status === "complete"));
  return { current, next: nextEntry ? feed.participants.find((participant) => participant.id === nextEntry.participantId) : undefined };
}

