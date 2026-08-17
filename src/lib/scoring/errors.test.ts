import { describe, expect, it } from "vitest";
import { isRevisionConflict } from "@/lib/scoring/errors";

describe("scoring error classification", () => {
  it("recognizes the non-retryable hosted conflict contract", () => {
    expect(isRevisionConflict({ code: "PT409", message: "REVISION_CONFLICT: expected 4, current 5." })).toBe(true);
  });

  it("keeps backward compatibility with the M2B SQLSTATE", () => {
    expect(isRevisionConflict({ code: "40001", message: "REVISION_CONFLICT" })).toBe(true);
  });

  it("does not turn unrelated command errors into conflicts", () => {
    expect(isRevisionConflict({ code: "22023", message: "INVALID_COMMAND" })).toBe(false);
  });
});

