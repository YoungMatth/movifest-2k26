"use server";

import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/auth/staff";
import { shootingErrorFromDatabase } from "@/lib/shooting/errors";
import type { ShootingActionState } from "@/lib/shooting/types";
import type { Json } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const failure = (message: string): ShootingActionState => ({ ok: false, message });
const text = (formData: FormData, name: string, max = 160) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};
const integer = (formData: FormData, name: string, fallback = 0) => {
  const value = Number.parseInt(text(formData, name, 8), 10);
  return Number.isInteger(value) ? value : fallback;
};

function identifier(formData: FormData, name: string): string {
  const value = text(formData, name, 80);
  if (!uuidPattern.test(value)) throw new Error(`Invalid ${name}.`);
  return value;
}

function scoringConfiguration(formData: FormData) {
  const scoringMode = text(formData, "scoringMode", 16);
  if (scoringMode === "simple") {
    return { scoringMode, scoringConfig: { minScore: integer(formData, "minScore", 0), maxScore: integer(formData, "maxScore", 99) } };
  }
  if (scoringMode !== "detailed") throw new Error("Choose a scoring mode.");
  const stationCount = Math.min(Math.max(integer(formData, "stationCount", 5), 1), 30);
  const attempts = integer(formData, "attemptsPerStation", 5);
  const pointValue = integer(formData, "pointValue", 1);
  const bonusAttempts = integer(formData, "bonusAttempts", 1);
  const bonusPointValue = integer(formData, "bonusPointValue", 2);
  return {
    scoringMode,
    scoringConfig: {
      units: Array.from({ length: stationCount }, (_, index) => ({
        id: `station-${index + 1}`,
        label: `Station ${String(index + 1).padStart(2, "0")}`,
        attempts,
        pointValue,
        bonusAttempts,
        bonusPointValue,
      })),
    },
  };
}

function commandPayload(command: string, formData: FormData): Json {
  const reason = text(formData, "reason", 300);
  switch (command) {
    case "update_contest": return { name: text(formData, "name", 100), scheduledAt: text(formData, "scheduledAt", 40), isPublished: formData.get("isPublished") === "on", reason };
    case "add_registered_participant": return { playerId: identifier(formData, "playerId") };
    case "add_guest_participant": return { guestName: text(formData, "guestName", 100), guestTeamName: text(formData, "guestTeamName", 100) };
    case "remove_participant": return { participantId: identifier(formData, "participantId"), reason };
    case "reorder_participant": return { participantId: identifier(formData, "participantId"), sortOrder: integer(formData, "sortOrder") };
    case "create_round": return { name: text(formData, "name", 80), label: text(formData, "label", 40), advancingCount: text(formData, "advancingCount", 8), ...scoringConfiguration(formData) };
    case "update_round": return { roundId: identifier(formData, "roundId"), name: text(formData, "name", 80), label: text(formData, "label", 40), advancingCount: text(formData, "advancingCount", 8), reason, ...scoringConfiguration(formData) };
    case "open_round": case "complete_round": case "reopen_round": return { roundId: identifier(formData, "roundId"), reason };
    case "select_current_run": return { roundEntryId: identifier(formData, "roundEntryId") };
    case "submit_run": case "correct_run": {
      const scoreBreakdown = { units: [...formData.keys()]
        .filter((key) => key.startsWith("unit.") && key.endsWith(".made"))
        .map((key) => {
          const id = key.slice(5, -5);
          return { id, made: integer(formData, key), bonusMade: integer(formData, `unit.${id}.bonus`) };
        }) };
      return { runId: identifier(formData, "runId"), score: integer(formData, "score"), scoreBreakdown, reason };
    }
    case "create_tiebreak_run": return { roundEntryId: identifier(formData, "roundEntryId"), reason };
    case "resolve_tie": case "confirm_qualifiers": return {
      roundId: identifier(formData, "roundId"),
      participantIds: formData.getAll("participantIds").filter((value): value is string => typeof value === "string" && uuidPattern.test(value)),
      reason,
    };
    case "finalize_contest": case "correct_winner": return { participantId: identifier(formData, "participantId"), reason };
    default: throw new Error("Unsupported 3PT operation.");
  }
}

export async function executeShootingAction(_previous: ShootingActionState, formData: FormData): Promise<ShootingActionState> {
  const session = await getStaffSession();
  if (!session) return failure("Staff access required.");
  const command = text(formData, "command", 40);
  const contestId = text(formData, "contestId", 80);
  const expectedRevision = integer(formData, "expectedRevision");
  const idempotencyKey = text(formData, "idempotencyKey", 80) || crypto.randomUUID();
  if (!uuidPattern.test(contestId) || !uuidPattern.test(idempotencyKey) || expectedRevision < 1) return failure("Contest state is invalid. Refresh and try again.");

  let payload: Json;
  try {
    payload = commandPayload(command, formData);
  } catch {
    return failure("Check the highlighted 3PT operation fields.");
  }
  const supabase = await createSupabaseServerClient();
  const { error } = command === "reorder_participant"
    ? await supabase.rpc("reorder_shooting_participant", {
      p_contest_id: contestId,
      p_participant_id: identifier(formData, "participantId"),
      p_new_order: integer(formData, "sortOrder"),
      p_expected_revision: expectedRevision,
      p_idempotency_key: idempotencyKey,
    })
    : await supabase.rpc("execute_shooting_command", {
      p_contest_id: contestId,
      p_command_type: command,
      p_expected_revision: expectedRevision,
      p_idempotency_key: idempotencyKey,
      p_payload: payload,
    });
  if (error) {
    const parsed = shootingErrorFromDatabase(error);
    return failure(parsed.message);
  }
  revalidatePath("/");
  revalidatePath("/contests/3pt");
  revalidatePath("/admin/contests/3pt");
  revalidatePath("/teams");
  return { ok: true, message: "Official 3PT state saved and audited." };
}

export async function createShootingContestAction(_previous: ShootingActionState, formData: FormData): Promise<ShootingActionState> {
  const session = await getStaffSession();
  if (!session || session.role !== "director") return failure("Director authority required.");
  const name = text(formData, "name", 100);
  const slug = text(formData, "slug", 100);
  const scheduledAt = text(formData, "scheduledAt", 40);
  const reason = text(formData, "reason", 300);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || name.length < 2 || !scheduledAt || reason.length < 8) {
    return failure("Name, URL slug, schedule, and a specific reason are required.");
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_shooting_contest", {
    target_tournament_id: session.tournamentId,
    contest_slug: slug,
    contest_name: name,
    contest_scheduled_at: scheduledAt,
    publish_contest: formData.get("isPublished") === "on",
    reason,
  });
  if (error) return failure(shootingErrorFromDatabase(error).message);
  revalidatePath("/");
  revalidatePath("/contests/3pt");
  revalidatePath("/admin/contests/3pt");
  return { ok: true, message: "3PT contest created. Add its participants and rounds next." };
}
