import { resolveTournamentDataConfiguration } from "@/lib/config/environment";
import { DemoPredictionRepository } from "@/lib/predictions/demo-repository";
import type { PredictionRepository } from "@/lib/predictions/repository";
import { SupabasePredictionRepository } from "@/lib/predictions/supabase-repository";

let repository: PredictionRepository | undefined;

export function getPredictionRepository(): PredictionRepository {
  if (repository) return repository;
  const configuration = resolveTournamentDataConfiguration();
  repository = configuration.source === "supabase"
    ? new SupabasePredictionRepository(
      configuration.supabaseUrl,
      configuration.supabasePublishableKey,
      configuration.tournamentSlug,
    )
    : new DemoPredictionRepository();
  return repository;
}

export type { PredictionRepository } from "@/lib/predictions/repository";
