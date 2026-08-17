export type RevisionDisposition = "stale" | "current" | "next" | "gap";

export function classifyRevision(currentRevision: number, incomingRevision: number): RevisionDisposition {
  if (incomingRevision < currentRevision) return "stale";
  if (incomingRevision === currentRevision) return "current";
  if (incomingRevision === currentRevision + 1) return "next";
  return "gap";
}

export function shouldRecoverOnChannelStatus(status: string): boolean {
  return status === "SUBSCRIBED";
}

export function isDegradedChannelStatus(status: string): boolean {
  return status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED";
}

