import { NextResponse } from "next/server";
import { ShootingError } from "@/lib/shooting/errors";
import { getShootingContestRepository } from "@/lib/shooting";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(
      { feed: await getShootingContestRepository().getPublicFeed() },
      { headers: { "Cache-Control": "public, max-age=0, must-revalidate" } },
    );
  } catch (error) {
    return NextResponse.json(
      { error: "The official 3PT feed is temporarily unavailable." },
      { status: error instanceof ShootingError ? error.status : 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

