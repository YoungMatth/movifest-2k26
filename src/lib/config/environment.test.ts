import { describe, expect, it } from "vitest";
import { EnvironmentConfigurationError, resolveTournamentDataConfiguration } from "@/lib/config/environment";

const validSupabase = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project-ref.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
};

describe("tournament data configuration", () => {
  it("uses demo mode when Supabase is not configured", () => {
    expect(resolveTournamentDataConfiguration({})).toMatchObject({ source: "demo" });
  });

  it("allows demo mode to be forced when Supabase variables exist", () => {
    expect(resolveTournamentDataConfiguration({ ...validSupabase, MOVIFEST_DATA_SOURCE: "demo" })).toMatchObject({ source: "demo" });
  });

  it("automatically selects a complete Supabase configuration", () => {
    expect(resolveTournamentDataConfiguration(validSupabase)).toMatchObject({ source: "supabase" });
  });

  it("never recognizes the removed legacy anon-key variable", () => {
    expect(() => resolveTournamentDataConfiguration({
      NEXT_PUBLIC_SUPABASE_URL: validSupabase.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-key",
    })).toThrow(EnvironmentConfigurationError);
  });

  it("rejects a partial Supabase configuration instead of silently showing demo scores", () => {
    expect(() => resolveTournamentDataConfiguration({ NEXT_PUBLIC_SUPABASE_URL: validSupabase.NEXT_PUBLIC_SUPABASE_URL }))
      .toThrow(EnvironmentConfigurationError);
  });

  it("rejects explicit Supabase mode when configuration is missing", () => {
    expect(() => resolveTournamentDataConfiguration({ MOVIFEST_DATA_SOURCE: "supabase" }))
      .toThrow(EnvironmentConfigurationError);
  });

  it("rejects unknown data-source values", () => {
    expect(() => resolveTournamentDataConfiguration({ MOVIFEST_DATA_SOURCE: "fallback" }))
      .toThrow(EnvironmentConfigurationError);
  });
});
