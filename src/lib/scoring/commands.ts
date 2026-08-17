import type { Match, MatchStatus } from "@/lib/domain/tournament";
import type { AuditStateDto } from "@/lib/scoring/audit";

export const MATCH_COMMANDS = [
  "start", "add_points", "add_foul", "remove_foul", "pause", "resume",
  "enter_overtime", "finalize", "undo", "director_score_correction",
  "director_foul_correction", "director_state_correction",
] as const;

export type MatchCommandType = (typeof MATCH_COMMANDS)[number];

export interface MatchCommandInput {
  command: MatchCommandType;
  expectedRevision: number;
  idempotencyKey: string;
  teamId?: string;
  amount?: number;
  targetStatus?: Exclude<MatchStatus, "cancelled">;
  reason?: string;
}

export interface AuditEventDto {
  id: string;
  action: string;
  actorId: string;
  revision: number;
  reason?: string;
  reversible: boolean;
  reversesEventId?: string;
  createdAt: string;
  before?: AuditStateDto;
  after?: AuditStateDto;
}

export interface MatchCommandResponse {
  match: Match;
  audits: AuditEventDto[];
  replayed: boolean;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isMatchCommandType(value: unknown): value is MatchCommandType {
  return typeof value === "string" && MATCH_COMMANDS.some((command) => command === value);
}

export function parseMatchCommandInput(value: unknown): MatchCommandInput | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  if (!isMatchCommandType(input.command)) return null;
  if (!Number.isInteger(input.expectedRevision) || (input.expectedRevision as number) < 1) return null;
  if (typeof input.idempotencyKey !== "string" || !uuidPattern.test(input.idempotencyKey)) return null;
  if (input.teamId !== undefined && (typeof input.teamId !== "string" || !uuidPattern.test(input.teamId))) return null;
  if (input.amount !== undefined && !Number.isInteger(input.amount)) return null;
  if (input.targetStatus !== undefined && !["scheduled", "ready", "live", "paused", "overtime", "finished"].includes(String(input.targetStatus))) return null;
  if (input.reason !== undefined && typeof input.reason !== "string") return null;
  return input as unknown as MatchCommandInput;
}
