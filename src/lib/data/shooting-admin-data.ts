import "server-only";

import type { StaffSession } from "@/lib/auth/staff";
import { parseShootingAdminDashboard } from "@/lib/shooting/parsers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getShootingAdminDashboard(session: StaffSession) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_shooting_admin_dashboard", { target_tournament_id: session.tournamentId });
  if (error) throw new Error("The authorized 3PT operations feed is unavailable.");
  return parseShootingAdminDashboard(data);
}

