import type { TournamentSnapshot } from "@/lib/domain/tournament";

/** Infrastructure-independent, event-scoped read boundary used by every public route. */
export interface TournamentRepository {
  getTournamentSnapshot(): Promise<TournamentSnapshot>;
  getHomepageData(): Promise<TournamentSnapshot>;
  getMatchById(matchId: string): Promise<TournamentSnapshot["matches"][number] | null>;
  getTeamBySlug(teamSlug: string): Promise<TournamentSnapshot["teams"][number] | null>;
}
