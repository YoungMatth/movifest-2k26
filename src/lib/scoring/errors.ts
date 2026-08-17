type ScoringCommandError = {
  code?: string;
  message: string;
};

export function isRevisionConflict(error: ScoringCommandError) {
  return error.code === "PT409" || error.code === "40001" || error.message.includes("REVISION_CONFLICT");
}

