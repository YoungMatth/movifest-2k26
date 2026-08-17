import { DemoTournamentRepository } from "@/lib/data/demo-repository";
import { SupabaseTournamentRepository } from "@/lib/data/supabase-repository";
import type { TournamentRepository } from "@/lib/data/tournament-repository";
import { resolveTournamentDataConfiguration } from "@/lib/config/environment";

let repository: TournamentRepository | undefined;

export function getTournamentRepository(): TournamentRepository {
  if (repository) return repository;

  const configuration = resolveTournamentDataConfiguration();
  if (configuration.source === "supabase") {
    repository = new SupabaseTournamentRepository(
      configuration.supabaseUrl,
      configuration.supabasePublishableKey,
      configuration.tournamentSlug,
    );
    return repository;
  }

  repository = new DemoTournamentRepository();
  return repository;
}

export type { TournamentRepository } from "@/lib/data/tournament-repository";
