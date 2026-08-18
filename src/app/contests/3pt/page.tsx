import type { Metadata } from "next";
import { ShootingContestExperience } from "@/components/shooting/shooting-contest-experience";
import { resolveTournamentDataConfiguration } from "@/lib/config/environment";
import { getShootingContestRepository } from "@/lib/shooting";

export const metadata: Metadata = { title: "3PT Contest" };

export default async function ThreePointPage() {
  const configuration = resolveTournamentDataConfiguration();
  const feed = await getShootingContestRepository().getPublicFeed();
  return <ShootingContestExperience initialFeed={feed} realtimeEnabled={configuration.source === "supabase"} />;
}
