import { describe, expect, it } from "vitest";
import { calculateDetailedScore, getRoundLeaderboard } from "@/lib/shooting/rules";
import type { ShootingContestFeed } from "@/lib/shooting/types";

const participants = ["alpha", "bravo", "charlie", "delta"].map((id, index) => ({
  id, displayName: id, isGuest: false, sortOrder: index + 1, status: "active" as const,
}));

function feed(scores: Array<number | undefined>, tieBreaks: Array<number | undefined> = []): ShootingContestFeed {
  const entries = participants.map((participant, index) => ({
    id: `entry-${participant.id}`, roundId: "round", participantId: participant.id, seedOrder: index + 1, qualificationState: "waiting" as const,
  }));
  return {
    contest: { id: "contest", tournamentId: "tournament", slug: "three-point", name: "3PT", scheduledAt: "2026-09-03T21:30:00+02:00", status: "review", version: 1, updatedAt: "2026-09-03T21:30:00+02:00" },
    rounds: [{ id: "round", name: "Qualifying", label: "QUALIFYING", sequence: 1, status: "review", advancingCount: 2, scoringMode: "simple" }],
    participants,
    entries,
    runs: entries.flatMap((entry, index) => [
      ...(scores[index] === undefined ? [] : [{ id: `run-${index}`, roundId: "round", roundEntryId: entry.id, participantId: entry.participantId, runType: "primary" as const, sequence: 1, status: "complete" as const, score: scores[index], revision: 1 }]),
      ...(tieBreaks[index] === undefined ? [] : [{ id: `tie-${index}`, roundId: "round", roundEntryId: entry.id, participantId: entry.participantId, runType: "tie_break" as const, sequence: 1, status: "complete" as const, score: tieBreaks[index], revision: 1 }]),
    ]),
    updatedAt: "2026-09-03T21:30:00+02:00",
  };
}

describe("shooting contest rules", () => {
  it("supports simple scoring without detailed attempts", () => {
    const rows = getRoundLeaderboard(feed([18, 17, 12, undefined]), "round");
    expect(rows.map((row) => row.primaryScore)).toEqual([18, 17, 12, undefined]);
    expect(rows[0]!.proposedState).toBe("proposed");
  });

  it("calculates configurable detailed station scoring", () => {
    expect(calculateDetailedScore({ units: [
      { id: "left", label: "Left", attempts: 5, pointValue: 1, bonusAttempts: 1, bonusPointValue: 2 },
      { id: "right", label: "Right", attempts: 3, pointValue: 2, bonusAttempts: 0, bonusPointValue: 0 },
    ] }, { units: [
      { id: "left", made: 3, bonusMade: 1 },
      { id: "right", made: 2, bonusMade: 0 },
    ] })).toBe(9);
  });

  it("keeps an unresolved cutoff tie explicit", () => {
    const rows = getRoundLeaderboard(feed([20, 17, 17, 10]), "round");
    expect(rows[1]!.rank).toBe(2);
    expect(rows[2]!.rank).toBe(2);
    expect(rows[1]!.isTied).toBe(true);
    expect(rows[1]!.proposedState).toBe("tied");
    expect(rows[2]!.proposedState).toBe("tied");
  });

  it("uses completed shoot-off scores to resolve a primary tie", () => {
    const rows = getRoundLeaderboard(feed([20, 17, 17, 10], [undefined, 4, 3, undefined]), "round");
    expect(rows[1]!.participant.id).toBe("bravo");
    expect(rows[1]!.rank).toBe(2);
    expect(rows[1]!.isTied).toBe(false);
    expect(rows[1]!.proposedState).toBe("proposed");
  });

  it("never uses participant names to resolve equal scores", () => {
    const tied = feed([15, 15, 9, 8]);
    tied.participants[0]!.displayName = "Zulu";
    tied.participants[1]!.displayName = "Alpha";
    const rows = getRoundLeaderboard(tied, "round");
    expect(rows.slice(0, 2).map((row) => row.participant.displayName)).toEqual(["Zulu", "Alpha"]);
    expect(rows[0]!.rank).toBe(rows[1]!.rank);
  });
});
