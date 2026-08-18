import { classifyRevision, shouldRecoverOnChannelStatus } from "@/lib/realtime/recovery";

/** Realtime is an invalidation signal only; next revisions and gaps both require an authoritative refetch. */
export function shouldRefetchShootingContest(currentRevision: number, signaledRevision: number): boolean {
  const disposition = classifyRevision(currentRevision, signaledRevision);
  return disposition === "next" || disposition === "gap";
}

export function shouldRefetchShootingContestOnStatus(status: string): boolean {
  return shouldRecoverOnChannelStatus(status);
}

