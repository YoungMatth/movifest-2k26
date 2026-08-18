export class ShootingError extends Error {
  constructor(message: string, public readonly code: string, public readonly status: number) {
    super(message);
    this.name = "ShootingError";
  }
}

export function shootingErrorFromDatabase(error: { code?: string; message?: string; details?: string }): ShootingError {
  const marker = `${error.message ?? ""} ${error.details ?? ""}`;
  if (error.code === "PT409" || /REVISION_CONFLICT|IDEMPOTENCY_CONFLICT/.test(marker)) {
    return new ShootingError("The contest changed on another device. Latest state loaded.", "REVISION_CONFLICT", 409);
  }
  if (error.code === "42501") return new ShootingError("Your tournament role does not allow this action.", "FORBIDDEN", 403);
  if (error.code === "P0002") return new ShootingError("The 3PT contest item was not found.", "NOT_FOUND", 404);
  if (error.code === "22023") return new ShootingError("Check the contest input and try again.", "INVALID_COMMAND", 400);
  return new ShootingError("The official 3PT feed is temporarily unavailable.", "SHOOTING_UNAVAILABLE", 503);
}

