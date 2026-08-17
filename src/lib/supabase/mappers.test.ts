import { describe, expect, it } from "vitest";
import { DemoTournamentRepository } from "@/lib/data/demo-repository";
import { TournamentDataError, assertSnapshotRelationships, mapTournamentProgram, mapTournamentRules } from "@/lib/supabase/mappers";

describe("Supabase database-to-domain mapping", () => {
  it("rejects an invalid rules payload instead of accepting corrupt official data", () => {
    expect(() => mapTournamentRules(null)).toThrow(TournamentDataError);
  });

  it("drops malformed program rows at the persistence boundary", () => {
    expect(mapTournamentProgram({ program: [{ time: "16:00", title: "Gates" }, "invalid"] })).toEqual([]);
  });

  it("rejects an incomplete court relationship", async () => {
    const snapshot = await new DemoTournamentRepository().getTournamentSnapshot();
    expect(() => assertSnapshotRelationships({ ...snapshot, courts: [] })).toThrow(TournamentDataError);
  });

  it("accepts a complete tournament snapshot", async () => {
    const snapshot = await new DemoTournamentRepository().getTournamentSnapshot();
    expect(() => assertSnapshotRelationships(snapshot)).not.toThrow();
  });
});
