import { describe, expect, it } from "vitest";
import { parseAuditState } from "@/lib/scoring/audit";

const snapshot = {
  match: { status: "live" },
  participants: [
    { side: "away", score: 2, team_fouls: 1 },
    { side: "home", score: 4, team_fouls: 3 },
  ],
};

describe("audit snapshot boundary", () => {
  it("maps authoritative home and away state regardless of row order", () => {
    expect(parseAuditState(snapshot)).toEqual({
      status: "live",
      homeScore: 4,
      awayScore: 2,
      homeFouls: 3,
      awayFouls: 1,
    });
  });

  it.each([
    null,
    {},
    { ...snapshot, match: null },
    { ...snapshot, participants: [{ side: "home", score: 1, team_fouls: 0 }] },
    { ...snapshot, participants: [{ side: "home", score: -1, team_fouls: 0 }, snapshot.participants[0]] },
  ])("rejects an incomplete or unsafe audit snapshot", (value) => {
    expect(parseAuditState(value)).toBeUndefined();
  });
});
