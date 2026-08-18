import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getPredictionRepository } from "@/lib/predictions";
import { PLAYER_PREDICTION_COOKIE } from "@/lib/predictions/session";

export async function DELETE() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PLAYER_PREDICTION_COOKIE)?.value;
  if (token) {
    try {
      await getPredictionRepository().revokeSession(token);
    } catch {
      // The local cookie is still cleared if the remote session already expired.
    }
  }
  cookieStore.delete(PLAYER_PREDICTION_COOKIE);
  return NextResponse.json({ signedOut: true }, { headers: { "Cache-Control": "private, no-store" } });
}
