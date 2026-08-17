import { describe, expect, it } from "vitest";
import { classifyRevision, isDegradedChannelStatus, shouldRecoverOnChannelStatus } from "@/lib/realtime/recovery";

describe("Realtime recovery policy", () => {
  it("ignores an out-of-order older payload", () => expect(classifyRevision(8, 7)).toBe("stale"));
  it("recognizes an already reconciled payload", () => expect(classifyRevision(8, 8)).toBe("current"));
  it("accepts the next contiguous revision", () => expect(classifyRevision(8, 9)).toBe("next"));
  it("detects missed updates after reconnect", () => expect(classifyRevision(8, 12)).toBe("gap"));
  it("refetches after a channel subscription succeeds", () => expect(shouldRecoverOnChannelStatus("SUBSCRIBED")).toBe(true));
  it.each(["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"])("marks %s as degraded", (status) => expect(isDegradedChannelStatus(status)).toBe(true));
});

