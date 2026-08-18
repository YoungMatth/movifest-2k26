import type { Metadata } from "next";
import { PredictionExperience } from "@/components/predictions/prediction-experience";
import { resolveTournamentDataConfiguration } from "@/lib/config/environment";
import { getTournamentRepository } from "@/lib/data";
import { getPredictionRepository } from "@/lib/predictions";
import { PredictionError } from "@/lib/predictions/errors";
import { readPlayerPredictionSession } from "@/lib/predictions/session";

export const metadata: Metadata = {
  title: "Pick’em",
  description: "Scegli la crew vincente, segui i tuoi risultati e scala la classifica giocatori MOVIFEST.",
};

export default async function PredictionsPage() {
  const [snapshot, sessionToken] = await Promise.all([
    getTournamentRepository().getTournamentSnapshot(),
    readPlayerPredictionSession(),
  ]);
  const repository = getPredictionRepository();
  let feed;
  try {
    feed = sessionToken ? await repository.getPlayerFeed(sessionToken) : await repository.getPublicFeed();
  } catch (error) {
    if (!(error instanceof PredictionError) || error.status !== 401) throw error;
    feed = await repository.getPublicFeed();
  }
  const configuration = resolveTournamentDataConfiguration();

  return (
    <PredictionExperience
      demoAccessCode={configuration.source === "demo" ? "M26-ABCD-0123-EF90" : undefined}
      groups={snapshot.groups}
      initialFeed={feed}
      matches={snapshot.matches}
      realtimeEnabled={configuration.source === "supabase"}
      teams={snapshot.teams}
      tournamentId={snapshot.tournament.id}
    />
  );
}
