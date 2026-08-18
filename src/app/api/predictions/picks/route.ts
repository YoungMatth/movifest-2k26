import { NextResponse } from "next/server";
import { getPredictionRepository } from "@/lib/predictions";
import { PredictionError } from "@/lib/predictions/errors";
import { readPlayerPredictionSession } from "@/lib/predictions/session";

interface PickBody { matchId?: unknown; teamId?: unknown }

function validIdentifier(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 80 && /^[a-zA-Z0-9-]+$/.test(value);
}

export async function POST(request: Request) {
  const sessionToken = await readPlayerPredictionSession();
  if (!sessionToken) {
    return NextResponse.json({ error: "Enter your player code first.", code: "PLAYER_SESSION_INVALID" }, { status: 401 });
  }

  let body: PickBody;
  try {
    body = await request.json() as PickBody;
  } catch {
    return NextResponse.json({ error: "Choose one of the two teams.", code: "INVALID_REQUEST" }, { status: 400 });
  }
  if (!validIdentifier(body.matchId) || !validIdentifier(body.teamId)) {
    return NextResponse.json({ error: "Choose one of the two teams.", code: "INVALID_REQUEST" }, { status: 400 });
  }

  try {
    const prediction = await getPredictionRepository().submitPick(sessionToken, body.matchId, body.teamId);
    return NextResponse.json({ prediction }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const predictionError = error instanceof PredictionError
      ? error
      : new PredictionError("The pick could not be saved.", "PREDICTION_UNAVAILABLE", 503);
    return NextResponse.json(
      { error: predictionError.message, code: predictionError.code },
      { status: predictionError.status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
