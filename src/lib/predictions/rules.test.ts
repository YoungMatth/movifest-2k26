import { describe, expect, it } from "vitest";
import { compareLeaderboardRows, isPlayerCodeShape, normalizePlayerCode, predictionAvailability } from "@/lib/predictions/rules";

describe("prediction rules", () => {
  it.each(["scheduled", "ready"] as const)("keeps %s matches open", (status) => {
    expect(predictionAvailability(status, true, true, false)).toBe("open");
  });

  it.each(["live", "paused", "overtime", "finished"] as const)("locks %s matches", (status) => {
    expect(predictionAvailability(status, true, true, false)).toBe("locked");
  });

  it("handles cancelled matches intentionally", () => {
    expect(predictionAvailability("cancelled", true, true, false)).toBe("cancelled");
    expect(predictionAvailability("scheduled", true, true, true)).toBe("cancelled");
  });

  it("normalizes printed access codes without weakening their required shape", () => {
    expect(normalizePlayerCode(" m26-abcd-0123-ef90 ")).toBe("M26ABCD0123EF90");
    expect(isPlayerCodeShape("M26-ABCD-0123-EF90")).toBe(true);
    expect(isPlayerCodeShape("M26-DEMO-PLAYER")).toBe(false);
  });

  it("sorts ties by score, correct picks, participation, name, then stable id", () => {
    const base = { teamName: "Crew", teamShortName: "CRW", currentStreak: 0, score: 3, correctPredictions: 3 };
    const rows = [
      { ...base, playerId: "b", displayName: "Zeta", totalPredictions: 3 },
      { ...base, playerId: "c", displayName: "Alpha", totalPredictions: 4 },
      { ...base, playerId: "a", displayName: "Alpha", totalPredictions: 4 },
      { ...base, playerId: "d", displayName: "Leader", score: 4, totalPredictions: 4 },
    ];
    expect(rows.sort(compareLeaderboardRows).map((row) => row.playerId)).toEqual(["d", "a", "c", "b"]);
  });
});
