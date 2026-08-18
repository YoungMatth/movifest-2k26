"use server";

import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/auth/staff";
import { parseProvisionedAccessCode } from "@/lib/data/prediction-admin-data";
import type { PredictionAdminActionState } from "@/lib/predictions/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const failure = (message: string): PredictionAdminActionState => ({ ok: false, message });
const text = (formData: FormData, name: string, max = 240) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};

async function director() {
  const session = await getStaffSession();
  if (!session || session.role !== "director") return null;
  return { session, supabase: await createSupabaseServerClient() };
}

export async function provisionPredictionCode(_previous: PredictionAdminActionState, formData: FormData): Promise<PredictionAdminActionState> {
  const context = await director();
  if (!context) return failure("Director authority required.");
  const playerId = text(formData, "playerId", 80);
  const reason = text(formData, "reason");
  if (!playerId || reason.length < 8) return failure("Choose a player and write a specific reason (at least 8 characters).");
  const { data, error } = await context.supabase.rpc("provision_player_access_code", { target_tournament_id: context.session.tournamentId, target_player_id: playerId, reason });
  if (error) return failure("Code provisioning was rejected. Check the player and reason.");
  revalidatePath("/admin/predictions");
  return { ok: true, message: "Code generated. Copy or print it now: it will not be listed again.", provisioned: parseProvisionedAccessCode(data) };
}

export async function updatePredictionSettings(_previous: PredictionAdminActionState, formData: FormData): Promise<PredictionAdminActionState> {
  const context = await director();
  if (!context) return failure("Director authority required.");
  const prizeCopy = text(formData, "prizeCopy");
  const reason = text(formData, "reason");
  if (!prizeCopy || reason.length < 8) return failure("Prize copy and a specific reason are required.");
  const { error } = await context.supabase.rpc("update_prediction_settings", { target_tournament_id: context.session.tournamentId, enabled: formData.get("enabled") === "on", prize_copy: prizeCopy, reason });
  if (error) return failure("Settings update was rejected.");
  revalidatePath("/"); revalidatePath("/predictions"); revalidatePath("/admin/predictions");
  return { ok: true, message: "Pick’em settings updated and audited." };
}

export async function invalidatePrediction(_previous: PredictionAdminActionState, formData: FormData): Promise<PredictionAdminActionState> {
  const context = await director();
  if (!context) return failure("Director authority required.");
  const predictionId = text(formData, "predictionId", 80);
  const reason = text(formData, "reason");
  if (!predictionId || reason.length < 8) return failure("A specific recovery reason is required.");
  const { error } = await context.supabase.rpc("invalidate_player_prediction", { target_tournament_id: context.session.tournamentId, target_prediction_id: predictionId, reason });
  if (error) return failure("Prediction invalidation was rejected.");
  revalidatePath("/predictions"); revalidatePath("/admin/predictions");
  return { ok: true, message: "Prediction invalidated and audit event recorded." };
}

export async function updatePredictionMatch(_previous: PredictionAdminActionState, formData: FormData): Promise<PredictionAdminActionState> {
  const context = await director();
  if (!context) return failure("Director authority required.");
  const matchId = text(formData, "matchId", 80);
  const reason = text(formData, "reason");
  if (!matchId || reason.length < 8) return failure("A specific match-change reason is required.");
  const { error } = await context.supabase.rpc("update_prediction_match", { target_tournament_id: context.session.tournamentId, target_match_id: matchId, enabled: formData.get("enabled") === "on", cancelled: formData.get("cancelled") === "on", reason });
  if (error) return failure("Match prediction update was rejected.");
  revalidatePath("/predictions"); revalidatePath("/admin/predictions");
  return { ok: true, message: "Match prediction state updated and audited." };
}
