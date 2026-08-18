import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getPredictionRepository } from "@/lib/predictions";
import { PredictionError } from "@/lib/predictions/errors";
import { isPlayerCodeShape } from "@/lib/predictions/rules";
import { PLAYER_PREDICTION_COOKIE, playerSessionCookieOptions } from "@/lib/predictions/session";

interface AccessBody { code?: unknown }

export async function POST(request: Request) {
  let body: AccessBody;
  try {
    body = await request.json() as AccessBody;
  } catch {
    return NextResponse.json({ error: "Enter a MOVIFEST player code.", code: "INVALID_REQUEST" }, { status: 400 });
  }

  if (typeof body.code !== "string" || body.code.length > 40 || !isPlayerCodeShape(body.code)) {
    return NextResponse.json({ error: "Check the MOVIFEST player code and try again.", code: "ACCESS_CODE_INVALID" }, { status: 401 });
  }

  const cookieStore = await cookies();
  const existing = cookieStore.get(PLAYER_PREDICTION_COOKIE)?.value;
  try {
    const claim = await getPredictionRepository().claimAccess(body.code, existing);
    cookieStore.set(PLAYER_PREDICTION_COOKIE, claim.sessionToken, playerSessionCookieOptions(claim.expiresAt));
    return NextResponse.json({ player: claim.player }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const predictionError = error instanceof PredictionError
      ? error
      : new PredictionError("Player access is temporarily unavailable.", "ACCESS_UNAVAILABLE", 503);
    return NextResponse.json(
      { error: predictionError.message, code: predictionError.code },
      { status: predictionError.status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
