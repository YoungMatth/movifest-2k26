import { NextResponse } from "next/server";
import { getTournamentRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const match = await getTournamentRepository().getMatchById(id);
  if (!match || !match.isPublished) return NextResponse.json({ error: "Match not found." }, { status: 404 });
  return NextResponse.json({ match }, { headers: { "Cache-Control": "no-store" } });
}

