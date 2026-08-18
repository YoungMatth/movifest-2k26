import type { ShootingPublicFeed } from "@/lib/shooting/types";

export interface ShootingContestRepository {
  getPublicFeed(): Promise<ShootingPublicFeed>;
}

