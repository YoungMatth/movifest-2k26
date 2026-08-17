import "server-only";

import { getTournamentRepository } from "@/lib/data";
import type { StaffSession } from "@/lib/auth/staff";
import type { AuditEventDto } from "@/lib/scoring/commands";
import { parseAuditState } from "@/lib/scoring/audit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getAdminSnapshot(session: StaffSession) {
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  if (snapshot.tournament.id !== session.tournamentId) throw new Error("The staff assignment does not match the configured tournament.");
  return snapshot;
}

export async function getMatchAudit(matchId: string, session: StaffSession): Promise<AuditEventDto[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("match_audit_events")
    .select("id,action_type,actor_id,revision,reason,is_reversible,reverses_event_id,created_at,tournament_id,before_state,after_state")
    .eq("match_id", matchId)
    .eq("tournament_id", session.tournamentId)
    .order("revision", { ascending: false })
    .limit(30);

  if (error) throw new Error("The official audit trail could not be loaded.");
  return (data ?? []).map((event) => {
    const before = parseAuditState(event.before_state);
    const after = parseAuditState(event.after_state);
    return {
      id: event.id,
      action: event.action_type,
      actorId: event.actor_id,
      revision: event.revision,
      ...(event.reason ? { reason: event.reason } : {}),
      reversible: event.is_reversible,
      ...(event.reverses_event_id ? { reversesEventId: event.reverses_event_id } : {}),
      createdAt: event.created_at,
      ...(before ? { before } : {}),
      ...(after ? { after } : {}),
    };
  });
}
