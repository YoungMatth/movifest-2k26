export class PredictionError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PredictionError";
  }
}

export function predictionErrorFromDatabase(error: { code?: string; message: string }): PredictionError {
  const [rawCode, rawMessage] = error.message.split(":", 2);
  const domainCode = rawCode?.trim() || "PREDICTION_ERROR";
  const message = rawMessage?.trim() || "Pick'em is temporarily unavailable.";
  const status = error.code === "PT401" ? 401
    : error.code === "PT403" || error.code === "42501" ? 403
      : error.code === "PT404" ? 404
        : error.code === "PT409" ? 409
          : error.code === "22023" ? 400
            : 503;
  return new PredictionError(message, domainCode, status);
}
