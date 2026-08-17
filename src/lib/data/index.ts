import { DemoTournamentRepository } from "@/lib/data/demo-repository";
import { SupabaseTournamentRepository } from "@/lib/data/supabase-repository";
import type { TournamentRepository } from "@/lib/data/tournament-repository";

let repository: TournamentRepository | undefined;

export function getTournamentRepository(): TournamentRepository {
  if (repository) return repository;

  const requestedSource = process.env.MOVIFEST_DATA_SOURCE?.trim().toLowerCase();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (requestedSource !== "demo" && supabaseUrl && supabaseAnonKey) {
    repository = new SupabaseTournamentRepository(
      supabaseUrl,
      supabaseAnonKey,
      process.env.MOVIFEST_TOURNAMENT_SLUG?.trim() || "movifest-2k26-3v3-open",
    );
    return repository;
  }

  repository = new DemoTournamentRepository();
  return repository;
}

export type { TournamentRepository } from "@/lib/data/tournament-repository";
