import "server-only";

import type { Json } from "@/lib/supabase/database.types";
import type {
  PredictionAdminDashboard,
  PredictionAuditEvent,
  PredictionInspection,
  PredictionLeaderboardRow,
  PredictionMatchAdminRow,
  PredictionPlayerAdminRow,
  PredictionSettings,
  ProvisionedAccessCode,
} from "@/lib/predictions/types";
import type { StaffSession } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid ${label} response.`);
  return value as Record<string, unknown>;
}
function array(value: unknown, label: string): unknown[] { if (!Array.isArray(value)) throw new Error(`Invalid ${label} response.`); return value; }
function string(value: unknown, label: string): string { if (typeof value !== "string") throw new Error(`Invalid ${label}.`); return value; }
function number(value: unknown, label: string): number { if (typeof value !== "number") throw new Error(`Invalid ${label}.`); return value; }
function boolean(value: unknown, label: string): boolean { if (typeof value !== "boolean") throw new Error(`Invalid ${label}.`); return value; }
function nullableString(value: unknown, label: string): string | null { return value === null || value === undefined ? null : string(value, label); }
function nullableNumber(value: unknown, label: string): number | null { return value === null || value === undefined ? null : number(value, label); }

function parseSettings(value: unknown): PredictionSettings {
  const row = record(value, "prediction settings");
  return { isEnabled: boolean(row.isEnabled, "enabled state"), correctPickPoints: number(row.correctPickPoints, "correct points"), prizeCopy: string(row.prizeCopy, "prize copy") };
}

function parseLeaderboard(value: unknown): PredictionLeaderboardRow[] {
  return array(value, "leaderboard").map((item) => {
    const row = record(item, "leaderboard row");
    return { rank: number(row.rank, "rank"), displayName: string(row.displayName, "display name"), teamName: string(row.teamName, "team"), teamShortName: string(row.teamShortName, "short team"), correctPredictions: number(row.correctPredictions, "correct count"), totalPredictions: number(row.totalPredictions, "pick count"), score: number(row.score, "score"), currentStreak: number(row.currentStreak, "streak"), isCurrentPlayer: boolean(row.isCurrentPlayer, "current player") };
  });
}

function parsePlayers(value: unknown): PredictionPlayerAdminRow[] {
  return array(value, "player access rows").map((item) => {
    const row = record(item, "player access row");
    const credentialStatus = string(row.credentialStatus, "credential status");
    if (credentialStatus !== "active" && credentialStatus !== "not_provisioned") throw new Error("Invalid credential status.");
    return { playerId: string(row.playerId, "player id"), displayName: string(row.displayName, "display name"), teamName: string(row.teamName, "team"), teamShortName: string(row.teamShortName, "short team"), credentialStatus, codeHint: nullableString(row.codeHint, "code hint"), generation: nullableNumber(row.generation, "generation"), predictionCount: number(row.predictionCount, "prediction count"), score: number(row.score, "score") };
  });
}

function parseMatches(value: unknown): PredictionMatchAdminRow[] {
  return array(value, "prediction matches").map((item) => {
    const row = record(item, "prediction match");
    return { matchId: string(row.matchId, "match id"), roundLabel: string(row.roundLabel, "round label"), scheduledAt: string(row.scheduledAt, "scheduled time"), matchStatus: string(row.matchStatus, "match status"), isEnabled: boolean(row.isEnabled, "match enabled state"), isCancelled: boolean(row.isCancelled, "match cancellation state"), cancellationReason: nullableString(row.cancellationReason, "cancellation reason"), predictionCount: number(row.predictionCount, "prediction count") };
  });
}

function parseInspection(value: unknown): PredictionInspection | null {
  if (value === null || value === undefined) return null;
  const row = record(value, "prediction inspection");
  return {
    playerId: string(row.playerId, "player id"), displayName: string(row.displayName, "display name"),
    picks: array(row.picks, "inspected picks").map((item) => {
      const pick = record(item, "inspected pick");
      const status = string(pick.status, "pick status");
      if (!["open", "locked", "cancelled", "correct", "wrong"].includes(status)) throw new Error("Invalid pick status.");
      return { predictionId: string(pick.predictionId, "prediction id"), matchId: string(pick.matchId, "match id"), selectedTeamId: string(pick.selectedTeamId, "selected team"), roundLabel: string(pick.roundLabel, "round label"), status: status as PredictionInspection["picks"][number]["status"], points: number(pick.points, "points"), invalidationReason: nullableString(pick.invalidationReason, "invalidation reason") };
    }),
  };
}

function parseAudit(value: unknown): PredictionAuditEvent[] {
  return array(value, "prediction audit").map((item) => {
    const row = record(item, "prediction audit event");
    return { id: string(row.id, "audit id"), action: string(row.action, "audit action"), actorId: string(row.actorId, "actor id"), playerId: nullableString(row.playerId, "player id"), predictionId: nullableString(row.predictionId, "prediction id"), matchId: nullableString(row.matchId, "match id"), reason: string(row.reason, "reason"), createdAt: string(row.createdAt, "created time") };
  });
}

export function parsePredictionAdminDashboard(value: Json): PredictionAdminDashboard {
  const payload = record(value, "prediction admin dashboard");
  return { settings: parseSettings(payload.settings), participantCount: number(payload.participantCount, "participant count"), players: parsePlayers(payload.players), matches: parseMatches(payload.matches), leaderboard: parseLeaderboard(payload.leaderboard), inspection: parseInspection(payload.inspection), audit: parseAudit(payload.audit) };
}

export function parseProvisionedAccessCode(value: Json): ProvisionedAccessCode {
  const row = record(value, "provisioned access code");
  return { playerId: string(row.playerId, "player id"), displayName: string(row.displayName, "display name"), teamName: string(row.teamName, "team"), accessCode: string(row.accessCode, "access code"), codeHint: string(row.codeHint, "code hint"), generation: number(row.generation, "generation") };
}

export async function getPredictionAdminDashboard(session: StaffSession, inspectedPlayerId?: string): Promise<PredictionAdminDashboard> {
  if (session.role !== "director") throw new Error("Director authority is required for prediction administration.");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_prediction_admin_dashboard", { target_tournament_id: session.tournamentId, ...(inspectedPlayerId ? { inspected_player_id: inspectedPlayerId } : {}) });
  if (error) throw new Error("The prediction control data could not be loaded.");
  return parsePredictionAdminDashboard(data);
}
