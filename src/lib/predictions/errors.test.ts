import { describe, expect, it } from "vitest";
import { predictionErrorFromDatabase } from "@/lib/predictions/errors";

describe("prediction database errors", () => {
  it("turns lock conflicts into safe public errors", () => {
    const error = predictionErrorFromDatabase({ code: "PT409", message: "PREDICTION_LOCKED: This match has started." });
    expect(error).toMatchObject({ code: "PREDICTION_LOCKED", status: 409, message: "This match has started." });
  });

  it("does not expose an unknown database message prefix as a success", () => {
    expect(predictionErrorFromDatabase({ code: "XX000", message: "unexpected" }).status).toBe(503);
  });
});
