export const DEFAULT_TOURNAMENT_SLUG = "movifest-2k26-3v3-open";

export type TournamentDataSource = "demo" | "supabase";

export type TournamentDataConfiguration =
  | { source: "demo"; tournamentSlug: string }
  | { source: "supabase"; tournamentSlug: string; supabaseUrl: string; supabasePublishableKey: string };

export class EnvironmentConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvironmentConfigurationError";
  }
}

function configured(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function validateSupabaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new EnvironmentConfigurationError("NEXT_PUBLIC_SUPABASE_URL must be a valid HTTPS URL.");
  }

  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) {
    throw new EnvironmentConfigurationError("NEXT_PUBLIC_SUPABASE_URL must be a hosted Supabase HTTPS URL.");
  }
  return url.toString().replace(/\/$/, "");
}

export function resolveTournamentDataConfiguration(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): TournamentDataConfiguration {
  const requestedSource = configured(environment.MOVIFEST_DATA_SOURCE)?.toLowerCase();
  const tournamentSlug = configured(environment.MOVIFEST_TOURNAMENT_SLUG) ?? DEFAULT_TOURNAMENT_SLUG;

  if (requestedSource && requestedSource !== "demo" && requestedSource !== "supabase") {
    throw new EnvironmentConfigurationError("MOVIFEST_DATA_SOURCE must be either demo or supabase.");
  }

  if (requestedSource === "demo") return { source: "demo", tournamentSlug };

  const supabaseUrl = configured(environment.NEXT_PUBLIC_SUPABASE_URL);
  const supabasePublishableKey = configured(environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  const hasCompleteSupabaseConfiguration = Boolean(supabaseUrl && supabasePublishableKey);
  const hasPartialSupabaseConfiguration = Boolean(supabaseUrl || supabasePublishableKey);

  if (requestedSource === "supabase" && !hasCompleteSupabaseConfiguration) {
    throw new EnvironmentConfigurationError(
      "Supabase mode requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  if (!requestedSource && hasPartialSupabaseConfiguration && !hasCompleteSupabaseConfiguration) {
    throw new EnvironmentConfigurationError(
      "Supabase configuration is incomplete; set both public variables or explicitly select demo mode.",
    );
  }

  if (supabaseUrl && supabasePublishableKey) {
    return {
      source: "supabase",
      tournamentSlug,
      supabaseUrl: validateSupabaseUrl(supabaseUrl),
      supabasePublishableKey,
    };
  }

  return { source: "demo", tournamentSlug };
}
