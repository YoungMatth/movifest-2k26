import { resolveTournamentDataConfiguration } from "@/lib/config/environment";
import { DemoShootingContestRepository } from "@/lib/shooting/demo-repository";
import type { ShootingContestRepository } from "@/lib/shooting/repository";
import { SupabaseShootingContestRepository } from "@/lib/shooting/supabase-repository";

let repository: ShootingContestRepository | undefined;

export function getShootingContestRepository(): ShootingContestRepository {
  if (repository) return repository;
  const configuration = resolveTournamentDataConfiguration();
  repository = configuration.source === "supabase"
    ? new SupabaseShootingContestRepository(configuration.supabaseUrl, configuration.supabasePublishableKey, configuration.tournamentSlug)
    : new DemoShootingContestRepository();
  return repository;
}

export type { ShootingContestRepository } from "@/lib/shooting/repository";

