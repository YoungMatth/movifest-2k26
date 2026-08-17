import { calculateGroupStandings } from "@/lib/domain/rules";
import type { Group, Match, Standing, TournamentSnapshot } from "@/lib/domain/tournament";
import { getParticipant, isUpcomingMatchStatus } from "@/lib/domain/tournament";

export interface GroupStandingSet {
  group: Group;
  rows: Standing[];
}

export function getAllGroupStandings(snapshot: TournamentSnapshot): GroupStandingSet[] {
  return [...snapshot.groups]
    .sort((first, second) => first.sortOrder - second.sortOrder)
    .map((group) => {
      const memberships = snapshot.groupMemberships
        .filter((membership) => membership.groupId === group.id)
        .sort((first, second) => (first.seed ?? Number.MAX_SAFE_INTEGER) - (second.seed ?? Number.MAX_SAFE_INTEGER));
      const teamIds = memberships.map((membership) => membership.teamId);
      return {
        group,
        rows: calculateGroupStandings({ groupId: group.id, teamIds, matches: snapshot.matches, drawOrder: teamIds }),
      };
    });
}

export function getTeamStanding(snapshot: TournamentSnapshot, teamId: string): { group: Group; standing: Standing } | null {
  for (const set of getAllGroupStandings(snapshot)) {
    const standing = set.rows.find((row) => row.teamId === teamId);
    if (standing) return { group: set.group, standing };
  }
  return null;
}

export function getMatchesForTeam(matches: Match[], teamId: string): Match[] {
  return matches
    .filter((match) => match.participants.some((participant) => participant.teamId === teamId))
    .sort((first, second) => new Date(first.scheduledAt).getTime() - new Date(second.scheduledAt).getTime());
}

export function getNextMatchForTeam(matches: Match[], teamId: string): Match | undefined {
  return getMatchesForTeam(matches, teamId).find((match) => isUpcomingMatchStatus(match.status));
}

export function getOpponentTeamId(match: Match, teamId: string): string {
  const home = getParticipant(match, "home");
  const away = getParticipant(match, "away");
  if (home.teamId === teamId) return away.teamId;
  if (away.teamId === teamId) return home.teamId;
  throw new Error(`Team ${teamId} is not in match ${match.id}.`);
}
