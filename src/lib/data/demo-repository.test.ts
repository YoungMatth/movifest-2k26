import { describe, expect, it } from "vitest";
import { DemoTournamentRepository } from "@/lib/data/demo-repository";
import { MATCH_STATUSES } from "@/lib/domain/tournament";

describe("DemoTournamentRepository contract", () => {
  it("returns a configurable, internally linked tournament snapshot", async () => {
    const repository = new DemoTournamentRepository();
    const snapshot = await repository.getTournamentSnapshot();
    const teamIds = new Set(snapshot.teams.map((team) => team.id));

    expect(snapshot.groups.length).toBeGreaterThan(1);
    expect(snapshot.groupMemberships.every((membership) => teamIds.has(membership.teamId))).toBe(true);
    expect(snapshot.matches.every((match) => MATCH_STATUSES.includes(match.status))).toBe(true);
    expect(snapshot.matches.some((match) => match.status === "live")).toBe(true);
    expect(snapshot.matches.some((match) => match.status === "finished")).toBe(true);
    expect(snapshot.matches.some((match) => match.status === "scheduled" || match.status === "ready")).toBe(true);
  });

  it("resolves dynamic match and team routes", async () => {
    const repository = new DemoTournamentRepository();
    await expect(repository.getMatchById("match-a3")).resolves.toMatchObject({ id: "match-a3" });
    await expect(repository.getTeamBySlug("ferrovia")).resolves.toMatchObject({ slug: "ferrovia" });
    await expect(repository.getMatchById("missing")).resolves.toBeNull();
    await expect(repository.getTeamBySlug("missing")).resolves.toBeNull();
  });
});
