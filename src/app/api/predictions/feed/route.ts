import { NextResponse } from "next/server";
import { getPredictionRepository } from "@/lib/predictions";
import { PredictionError } from "@/lib/predictions/errors";
import { readPlayerPredictionSession } from "@/lib/predictions/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const repository = getPredictionRepository();
  const sessionToken = await readPlayerPredictionSession();
  try {
    const feed = sessionToken
      ? await repository.getPlayerFeed(sessionToken)
      : await repository.getPublicFeed();
    return NextResponse.json({ feed }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof PredictionError && error.status === 401) {
      return NextResponse.json(
        { feed: await repository.getPublicFeed(), sessionExpired: true },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Prediction feed unavailable." },
      { status: error instanceof PredictionError ? error.status : 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
