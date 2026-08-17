import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type StaffRole = "director" | "scorekeeper";

export interface StaffSession {
  userId: string;
  email: string;
  tournamentId: string;
  role: StaffRole;
}

export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const subject = typeof claims?.sub === "string" ? claims.sub : null;
  if (error || !subject) return null;

  const { data: membership, error: membershipError } = await supabase
    .from("tournament_memberships")
    .select("tournament_id,role")
    .eq("profile_id", subject)
    .eq("is_active", true)
    .in("role", ["director", "scorekeeper"])
    .order("role", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membershipError || !membership || (membership.role !== "director" && membership.role !== "scorekeeper")) return null;

  return {
    userId: subject,
    email: typeof claims?.email === "string" ? claims.email : "staff@movifest.local",
    tournamentId: membership.tournament_id,
    role: membership.role,
  };
});

export async function requireStaffPage(): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) redirect("/admin/login?error=access");
  return session;
}
