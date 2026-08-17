import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMatchAudit } from "@/lib/data/admin-data";
import { getTournamentRepository } from "@/lib/data";
import { parseMatchCommandInput } from "@/lib/scoring/commands";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function currentMatch(id: string) {
  return getTournamentRepository().getMatchById(id);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStaffSession();
  if (!session) return NextResponse.json({ error: "Sessione non valida o ruolo non autorizzato." }, { status: 401 });

  const { id } = await context.params;
  const initialMatch = await currentMatch(id);
  if (!initialMatch || initialMatch.tournamentId !== session.tournamentId) {
    return NextResponse.json({ error: "Partita non assegnata a questo torneo." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Comando JSON non valido." }, { status: 400 });
  }
  const input = parseMatchCommandInput(body);
  if (!input) return NextResponse.json({ error: "Comando incompleto o non valido." }, { status: 422 });

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("execute_match_command", {
    p_match_id: id,
    p_command_type: input.command,
    p_expected_revision: input.expectedRevision,
    p_idempotency_key: input.idempotencyKey,
    ...(input.teamId ? { p_team_id: input.teamId } : {}),
    ...(input.amount !== undefined ? { p_amount: input.amount } : {}),
    ...(input.targetStatus ? { p_target_status: input.targetStatus } : {}),
    ...(input.reason ? { p_reason: input.reason } : {}),
  });

  if (error) {
    const match = await currentMatch(id);
    const isConflict = error.code === "40001" || error.message.includes("REVISION_CONFLICT");
    const forbidden = error.code === "42501";
    return NextResponse.json(
      { error: error.message.replace(/^[A-Z_]+:\s*/, ""), match },
      { status: isConflict ? 409 : forbidden ? 403 : 422 },
    );
  }

  const [match, audits] = await Promise.all([currentMatch(id), getMatchAudit(id, session)]);
  if (!match) return NextResponse.json({ error: "Stato autorevole non disponibile dopo il comando." }, { status: 500 });
  const replayed = Boolean(data && typeof data === "object" && !Array.isArray(data) && data.replayed === true);
  return NextResponse.json({ match, audits, replayed }, { headers: { "Cache-Control": "no-store" } });
}

