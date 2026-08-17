import { describe, expect, it } from "vitest";
import type { Match, MatchParticipant, MatchStatus } from "@/lib/domain/tournament";
import { calculateGroupStandings, deriveVisibleClockSeconds, evaluateMatch } from "@/lib/domain/rules";

interface MatchFactoryOptions {
  id?: string;
  home?: string;
  away?: string;
  homeScore?: number;
  awayScore?: number;
  homeOvertimePoints?: number;
  awayOvertimePoints?: number;
  remainingSeconds?: number;
  status?: MatchStatus;
  winnerTeamId?: string;
}

function participant(side: MatchParticipant["side"], teamId: string, score: number, overtimePoints = 0): MatchParticipant {
  return { side, teamId, score, overtimePoints, teamFouls: 0, timeoutsRemaining: 1 };
}

function match(options: MatchFactoryOptions = {}): Match {
  const home = options.home ?? "alpha";
  const away = options.away ?? "bravo";
  return {
    id: options.id ?? `${home}-${away}`,
    version: 1,
    tournamentId: "movifest",
    stageId: "groups",
    groupId: "group-a",
    roundLabel: "Girone",
    courtId: "court-1",
    scheduledAt: "2026-09-03T16:00:00+02:00",
    status: options.status ?? "live",
    participants: [
      participant("home", home, options.homeScore ?? 0, options.homeOvertimePoints),
      participant("away", away, options.awayScore ?? 0, options.awayOvertimePoints),
    ],
    timing: {
      durationSeconds: 540,
      remainingSeconds: options.remainingSeconds ?? 120,
      shotClockSeconds: 14,
      ...(options.status === "overtime" ? { overtimeStartedAt: "2026-09-03T16:09:00+02:00" } : {}),
    },
    targetScore: 21,
    winnerTeamId: options.winnerTeamId,
    isPublished: true,
  };
}

describe("match completion rules", () => {
  it("keeps a normal regulation game live while time remains", () => {
    expect(evaluateMatch(match({ homeScore: 14, awayScore: 11, remainingSeconds: 20 }))).toEqual({ state: "continue" });
  });

  it("ends a game early when a team reaches 21", () => {
    expect(evaluateMatch(match({ homeScore: 21, awayScore: 18, remainingSeconds: 73 }))).toEqual({
      state: "finished", winnerTeamId: "alpha", reason: "target_score",
    });
  });

  it("ends regulation on expiry when one team leads", () => {
    expect(evaluateMatch(match({ homeScore: 18, awayScore: 16, remainingSeconds: 0 }))).toEqual({
      state: "finished", winnerTeamId: "alpha", reason: "regulation_time",
    });
  });

  it("moves a tied regulation game into overtime", () => {
    expect(evaluateMatch(match({ homeScore: 17, awayScore: 17, remainingSeconds: 0 }))).toEqual({
      state: "overtime", reason: "regulation_tie",
    });
  });

  it("does not finish overtime after only one overtime point", () => {
    expect(evaluateMatch(match({ status: "overtime", homeScore: 18, awayScore: 17, homeOvertimePoints: 1 }))).toEqual({ state: "continue" });
  });

  it("finishes overtime when a team reaches two overtime points", () => {
    expect(evaluateMatch(match({ status: "overtime", homeScore: 19, awayScore: 17, homeOvertimePoints: 2 }))).toEqual({
      state: "finished", winnerTeamId: "alpha", reason: "overtime_target",
    });
  });
});

describe("visible match clock", () => {
  it("does not consume time before the authoritative start", () => {
    const stagedMatch = match({ remainingSeconds: 318 });
    stagedMatch.timing.startedAt = "2026-09-03T16:25:00Z";
    stagedMatch.timing.clockUpdatedAt = "2026-08-17T18:20:00Z";

    expect(deriveVisibleClockSeconds(stagedMatch, Date.parse("2026-08-17T18:30:00Z"))).toBe(318);
  });

  it("derives a live countdown locally from the last committed anchor", () => {
    const liveMatch = match({ remainingSeconds: 318 });
    liveMatch.timing.startedAt = "2026-09-03T16:25:00Z";
    liveMatch.timing.clockUpdatedAt = "2026-09-03T16:26:00Z";

    expect(deriveVisibleClockSeconds(liveMatch, Date.parse("2026-09-03T16:26:08Z"))).toBe(310);
  });
});

describe("group standings", () => {
  it("sorts teams by number of wins", () => {
    const rows = calculateGroupStandings({ groupId: "group-a", teamIds: ["alpha", "bravo", "charlie"], matches: [
      match({ status: "finished", home: "alpha", away: "bravo", homeScore: 18, awayScore: 15, winnerTeamId: "alpha" }),
      match({ id: "alpha-charlie", status: "finished", home: "alpha", away: "charlie", homeScore: 21, awayScore: 12, winnerTeamId: "alpha" }),
    ] });
    expect(rows.map((row) => row.teamId)).toEqual(["alpha", "bravo", "charlie"]);
    expect(rows[0]?.wins).toBe(2);
  });

  it("uses head-to-head before point difference", () => {
    const rows = calculateGroupStandings({ groupId: "group-a", teamIds: ["alpha", "bravo", "charlie", "delta"], matches: [
      match({ id: "a-b", status: "finished", home: "alpha", away: "bravo", homeScore: 15, awayScore: 14, winnerTeamId: "alpha" }),
      match({ id: "a-c", status: "finished", home: "alpha", away: "charlie", homeScore: 15, awayScore: 14, winnerTeamId: "alpha" }),
      match({ id: "b-c", status: "finished", home: "bravo", away: "charlie", homeScore: 21, awayScore: 1, winnerTeamId: "bravo" }),
      match({ id: "b-d", status: "finished", home: "bravo", away: "delta", homeScore: 21, awayScore: 1, winnerTeamId: "bravo" }),
    ] });
    expect(rows[0]?.teamId).toBe("alpha");
    expect(rows[0]?.pointDifference).toBeLessThan(rows[1]?.pointDifference ?? 0);
  });

  it("uses point difference when head-to-head is level", () => {
    const rows = calculateGroupStandings({ groupId: "group-a", teamIds: ["alpha", "bravo", "charlie"], matches: [
      match({ id: "a-b", status: "finished", home: "alpha", away: "bravo", homeScore: 21, awayScore: 20, winnerTeamId: "alpha" }),
      match({ id: "b-c", status: "finished", home: "bravo", away: "charlie", homeScore: 21, awayScore: 5, winnerTeamId: "bravo" }),
      match({ id: "c-a", status: "finished", home: "charlie", away: "alpha", homeScore: 21, awayScore: 10, winnerTeamId: "charlie" }),
    ] });
    expect(rows.map((row) => row.teamId)).toEqual(["bravo", "charlie", "alpha"]);
  });

  it("uses points scored after an equal point difference", () => {
    const rows = calculateGroupStandings({ groupId: "group-a", teamIds: ["alpha", "bravo", "charlie", "delta"], matches: [
      match({ id: "a-c", status: "finished", home: "alpha", away: "charlie", homeScore: 19, awayScore: 14, winnerTeamId: "alpha" }),
      match({ id: "a-d", status: "finished", home: "alpha", away: "delta", homeScore: 10, awayScore: 15, winnerTeamId: "delta" }),
      match({ id: "b-c", status: "finished", home: "bravo", away: "charlie", homeScore: 21, awayScore: 16, winnerTeamId: "bravo" }),
      match({ id: "b-d", status: "finished", home: "bravo", away: "delta", homeScore: 12, awayScore: 17, winnerTeamId: "delta" }),
    ] });
    expect(rows.findIndex((row) => row.teamId === "bravo")).toBeLessThan(rows.findIndex((row) => row.teamId === "alpha"));
  });

  it("calculates a deterministic multi-team table and ignores unfinished matches", () => {
    const rows = calculateGroupStandings({
      groupId: "group-a",
      teamIds: ["alpha", "bravo", "charlie", "delta"],
      drawOrder: ["delta", "charlie", "bravo", "alpha"],
      matches: [
        match({ id: "a-b", status: "finished", home: "alpha", away: "bravo", homeScore: 21, awayScore: 18, winnerTeamId: "alpha" }),
        match({ id: "c-d", status: "finished", home: "charlie", away: "delta", homeScore: 21, awayScore: 18, winnerTeamId: "charlie" }),
        match({ id: "future", status: "scheduled", home: "alpha", away: "charlie" }),
      ],
    });
    expect(rows).toHaveLength(4);
    expect(rows.every((row, index) => row.rank === index + 1)).toBe(true);
    expect(rows.reduce((sum, row) => sum + row.played, 0)).toBe(4);
  });
});
