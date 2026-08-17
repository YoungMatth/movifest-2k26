import { describe, expect, it } from "vitest";
import { parseMatchCommandInput } from "@/lib/scoring/commands";

const valid = { command: "add_points", expectedRevision: 4, idempotencyKey: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", teamId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", amount: 2 };

describe("score command boundary validation", () => {
  it("accepts a complete scoring command", () => expect(parseMatchCommandInput(valid)).toEqual(valid));
  it("rejects an unsupported command", () => expect(parseMatchCommandInput({ ...valid, command: "set_score" })).toBeNull());
  it("rejects a missing idempotency key", () => expect(parseMatchCommandInput({ ...valid, idempotencyKey: undefined })).toBeNull());
  it("rejects a malformed idempotency key", () => expect(parseMatchCommandInput({ ...valid, idempotencyKey: "retry-1" })).toBeNull());
  it("rejects a malformed participant id", () => expect(parseMatchCommandInput({ ...valid, teamId: "team-a" })).toBeNull());
  it("rejects a zero revision", () => expect(parseMatchCommandInput({ ...valid, expectedRevision: 0 })).toBeNull());
  it("rejects a fractional revision", () => expect(parseMatchCommandInput({ ...valid, expectedRevision: 1.5 })).toBeNull());
  it("rejects a fractional point amount", () => expect(parseMatchCommandInput({ ...valid, amount: 1.5 })).toBeNull());
  it("accepts a director state correction with a reason", () => expect(parseMatchCommandInput({ command: "director_state_correction", expectedRevision: 9, idempotencyKey: valid.idempotencyKey, targetStatus: "paused", reason: "Referto verificato" })).not.toBeNull());
  it("rejects an unsupported target state", () => expect(parseMatchCommandInput({ ...valid, targetStatus: "cancelled" })).toBeNull());
  it("rejects null and array bodies", () => {
    expect(parseMatchCommandInput(null)).toBeNull();
    expect(parseMatchCommandInput([])).toBeNull();
  });
});
