import "server-only";

import { createClient } from "@supabase/supabase-js";
import { shootingErrorFromDatabase } from "@/lib/shooting/errors";
import { parseShootingPublicFeed } from "@/lib/shooting/parsers";
import type { ShootingContestRepository } from "@/lib/shooting/repository";
import type { Database } from "@/lib/supabase/database.types";

export class SupabaseShootingContestRepository implements ShootingContestRepository {
  private readonly client;

  constructor(url: string, publishableKey: string, private readonly tournamentSlug: string) {
    this.client = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  async getPublicFeed() {
    const { data, error } = await this.client.rpc("get_shooting_public_feed", { tournament_slug: this.tournamentSlug });
    if (error) throw shootingErrorFromDatabase(error);
    return parseShootingPublicFeed(data);
  }
}

