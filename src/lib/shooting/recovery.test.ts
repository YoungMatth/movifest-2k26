import { describe, expect, it } from "vitest";
import { shouldRefetchShootingContest, shouldRefetchShootingContestOnStatus } from "@/lib/shooting/recovery";

describe("3PT Realtime recovery policy", () => {
  it("refetches authoritative state for the next committed revision", () => {
    expect(shouldRefetchShootingContest(12, 13)).toBe(true);
  });

  it("refetches after a revision gap and ignores stale duplicate signals", () => {
    expect(shouldRefetchShootingContest(12, 16)).toBe(true);
    expect(shouldRefetchShootingContest(12, 11)).toBe(false);
    expect(shouldRefetchShootingContest(12, 12)).toBe(false);
  });

  it("refetches after a successful Realtime resubscription", () => {
    expect(shouldRefetchShootingContestOnStatus("SUBSCRIBED")).toBe(true);
    expect(shouldRefetchShootingContestOnStatus("CHANNEL_ERROR")).toBe(false);
  });
});

