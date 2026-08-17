import type { TournamentRepository } from "@/lib/data/tournament-repository";
import type { Match, MatchParticipant, Player, RosterEntry, Team, TournamentSnapshot } from "@/lib/domain/tournament";

const teams: Team[] = [
  { id: "ferrovia", slug: "ferrovia", name: "Ferrovia", shortName: "FER", city: "Bologna", mark: "FV", primaryColor: "#FF6500", secondaryColor: "#101010", status: "active" },
  { id: "rione-21", slug: "rione-21", name: "Rione 21", shortName: "R21", city: "Milano", mark: "21", primaryColor: "#DFFF32", secondaryColor: "#101010", status: "active" },
  { id: "southside", slug: "southside", name: "Southside", shortName: "STH", city: "Roma", mark: "SS", primaryColor: "#F4F0E8", secondaryColor: "#101010", status: "active" },
  { id: "notturni", slug: "notturni", name: "Notturni", shortName: "NOT", city: "Torino", mark: "NT", primaryColor: "#7772FF", secondaryColor: "#F4F0E8", status: "active" },
  { id: "linea-rossa", slug: "linea-rossa", name: "Linea Rossa", shortName: "LR", city: "Firenze", mark: "LR", primaryColor: "#E24132", secondaryColor: "#F4F0E8", status: "active" },
  { id: "randagi", slug: "randagi", name: "I Randagi", shortName: "RND", city: "Napoli", mark: "IR", primaryColor: "#2EA98B", secondaryColor: "#101010", status: "active" },
];

const players: Player[] = [
  { id: "p-fer-01", slug: "dario-ferri", displayName: "Dario Ferri", number: 7, city: "Bologna" },
  { id: "p-fer-02", slug: "niko-russo", displayName: "Niko Russo", number: 11, city: "Modena" },
  { id: "p-fer-03", slug: "teo-bassi", displayName: "Teo Bassi", number: 24, city: "Bologna" },
  { id: "p-r21-01", slug: "malik-costa", displayName: "Malik Costa", number: 1, city: "Milano" },
  { id: "p-r21-02", slug: "samir-longhi", displayName: "Samir Longhi", number: 8, city: "Milano" },
  { id: "p-r21-03", slug: "eli-ventura", displayName: "Eli Ventura", number: 21, city: "Monza" },
  { id: "p-sou-01", slug: "leon-moretti", displayName: "Leon Moretti", number: 3, city: "Roma" },
  { id: "p-sou-02", slug: "mattia-leone", displayName: "Mattia Leone", number: 12, city: "Roma" },
  { id: "p-sou-03", slug: "gio-santini", displayName: "Gio Santini", number: 23, city: "Latina" },
  { id: "p-not-01", slug: "amir-valli", displayName: "Amir Valli", number: 0, city: "Torino" },
  { id: "p-not-02", slug: "riki-fontana", displayName: "Riki Fontana", number: 5, city: "Torino" },
  { id: "p-not-03", slug: "luca-nardi", displayName: "Luca Nardi", number: 13, city: "Asti" },
  { id: "p-lir-01", slug: "tommy-riva", displayName: "Tommy Riva", number: 4, city: "Firenze" },
  { id: "p-lir-02", slug: "jacopo-serra", displayName: "Jacopo Serra", number: 10, city: "Prato" },
  { id: "p-lir-03", slug: "alessandro-della-palma", displayName: "Alessandro Della Palma", number: 32, city: "Firenze" },
  { id: "p-ran-01", slug: "nico-vita", displayName: "Nico Vita", number: 6, city: "Napoli" },
  { id: "p-ran-02", slug: "omar-gallo", displayName: "Omar Gallo", number: 14, city: "Caserta" },
  { id: "p-ran-03", slug: "fabio-esposito", displayName: "Fabio Esposito", number: 25, city: "Napoli" },
];

const playerTeamPairs = [
  ["ferrovia", "p-fer-01", "captain"], ["ferrovia", "p-fer-02", "player"], ["ferrovia", "p-fer-03", "player"],
  ["rione-21", "p-r21-01", "captain"], ["rione-21", "p-r21-02", "player"], ["rione-21", "p-r21-03", "player"],
  ["southside", "p-sou-01", "captain"], ["southside", "p-sou-02", "player"], ["southside", "p-sou-03", "player"],
  ["notturni", "p-not-01", "captain"], ["notturni", "p-not-02", "player"], ["notturni", "p-not-03", "player"],
  ["linea-rossa", "p-lir-01", "captain"], ["linea-rossa", "p-lir-02", "player"], ["linea-rossa", "p-lir-03", "player"],
  ["randagi", "p-ran-01", "captain"], ["randagi", "p-ran-02", "player"], ["randagi", "p-ran-03", "player"],
] as const;

const rosterEntries: RosterEntry[] = playerTeamPairs.map(([teamId, playerId, role]) => ({
  id: `roster-${playerId}`, tournamentId: "movifest-2k26", teamId, playerId, role, status: "approved",
}));

function participant(side: MatchParticipant["side"], teamId: string, score: number, teamFouls: number, timeoutsRemaining = 1, overtimePoints = 0): MatchParticipant {
  return { side, teamId, score, teamFouls, timeoutsRemaining, overtimePoints };
}

function demoMatch(input: {
  id: string; groupId?: string; roundLabel: string; courtId: string; scheduledAt: string; status: Match["status"];
  home: MatchParticipant; away: MatchParticipant; remainingSeconds: number; winnerTeamId?: string; lastPlay?: string; overtime?: boolean;
}): Match {
  return {
    id: input.id,
    version: 1,
    tournamentId: "movifest-2k26",
    stageId: input.groupId ? "stage-groups" : "stage-knockout",
    groupId: input.groupId,
    roundLabel: input.roundLabel,
    courtId: input.courtId,
    scheduledAt: input.scheduledAt,
    status: input.status,
    participants: [input.home, input.away],
    timing: {
      durationSeconds: 540,
      remainingSeconds: input.remainingSeconds,
      shotClockSeconds: 14,
      ...(input.status !== "scheduled" && input.status !== "ready" ? { startedAt: input.scheduledAt } : {}),
      ...(input.overtime ? { overtimeStartedAt: "2026-09-03T17:44:00+02:00" } : {}),
      ...(input.status === "finished" ? { endedAt: "2026-09-03T18:00:00+02:00" } : {}),
    },
    targetScore: 21,
    possessionTeamId: input.status === "live" ? input.away.teamId : undefined,
    winnerTeamId: input.winnerTeamId,
    lastPlay: input.lastPlay,
    isPublished: true,
  };
}

const matches: Match[] = [
  demoMatch({ id: "match-a1", groupId: "group-a", roundLabel: "Girone A · Game 01", courtId: "court-1", scheduledAt: "2026-09-03T17:20:00+02:00", status: "finished", home: participant("home", "ferrovia", 21, 5, 0), away: participant("away", "southside", 16, 7, 0), remainingSeconds: 73, winnerTeamId: "ferrovia" }),
  demoMatch({ id: "match-a2", groupId: "group-a", roundLabel: "Girone A · Game 02", courtId: "court-2", scheduledAt: "2026-09-03T17:35:00+02:00", status: "finished", home: participant("home", "rione-21", 19, 8, 0, 2), away: participant("away", "southside", 17, 6, 0), remainingSeconds: 0, winnerTeamId: "rione-21", overtime: true }),
  demoMatch({ id: "match-b1", groupId: "group-b", roundLabel: "Girone B · Game 01", courtId: "court-1", scheduledAt: "2026-09-03T17:50:00+02:00", status: "finished", home: participant("home", "notturni", 18, 7, 0), away: participant("away", "randagi", 21, 9, 0), remainingSeconds: 18, winnerTeamId: "randagi" }),
  demoMatch({ id: "match-b2", groupId: "group-b", roundLabel: "Girone B · Game 02", courtId: "court-2", scheduledAt: "2026-09-03T18:00:00+02:00", status: "finished", home: participant("home", "linea-rossa", 15, 5), away: participant("away", "notturni", 17, 6), remainingSeconds: 0, winnerTeamId: "notturni" }),
  demoMatch({ id: "match-a3", groupId: "group-a", roundLabel: "Girone A · Game 03", courtId: "court-1", scheduledAt: "2026-09-03T18:10:00+02:00", status: "live", home: participant("home", "ferrovia", 17, 6), away: participant("away", "rione-21", 15, 8, 0), remainingSeconds: 102, lastPlay: "Ferri +2 dall’arco" }),
  demoMatch({ id: "match-b3", groupId: "group-b", roundLabel: "Girone B · Game 03", courtId: "court-2", scheduledAt: "2026-09-03T18:35:00+02:00", status: "ready", home: participant("home", "randagi", 0, 0), away: participant("away", "linea-rossa", 0, 0), remainingSeconds: 540 }),
  demoMatch({ id: "match-cross-1", roundLabel: "Cross game · Slot 01", courtId: "court-1", scheduledAt: "2026-09-03T19:20:00+02:00", status: "scheduled", home: participant("home", "ferrovia", 0, 0), away: participant("away", "notturni", 0, 0), remainingSeconds: 540 }),
];

const baseSnapshot: TournamentSnapshot = {
  tournament: {
    id: "movifest-2k26", slug: "movifest-2k26-3v3-open", name: "MOVIFEST 2K26 — 3v3 OPEN", shortName: "MOVIFEST 2K26",
    startsAt: "2026-09-03T16:00:00+02:00", endsAt: "2026-09-03T23:30:00+02:00", timezone: "Europe/Rome",
    venueId: "movifest-arena", formatLabel: "3V3 OPEN", status: "published",
    rules: {
      regulationSeconds: 540, targetScore: 21, overtimeTargetPoints: 2, shotClockSeconds: 14,
      foulPenaltyThreshold: 7, doublePenaltyThreshold: 10,
      tiebreakOrder: ["wins", "head_to_head", "point_difference", "points_scored", "draw"],
    },
  },
  venues: [{ id: "movifest-arena", name: "MOVIFEST ARENA", address: "Venue in definizione" }],
  courts: [
    { id: "court-1", venueId: "movifest-arena", name: "Court 01", shortName: "C01", sortOrder: 1, isActive: true },
    { id: "court-2", venueId: "movifest-arena", name: "Court 02", shortName: "C02", sortOrder: 2, isActive: true },
  ],
  stages: [
    { id: "stage-groups", tournamentId: "movifest-2k26", name: "Group stage", kind: "group", sequence: 1, status: "active" },
    { id: "stage-knockout", tournamentId: "movifest-2k26", name: "Knockout", kind: "single_elimination", sequence: 2, status: "draft" },
  ],
  groups: [
    { id: "group-a", stageId: "stage-groups", slug: "girone-a", name: "Girone A", sortOrder: 1 },
    { id: "group-b", stageId: "stage-groups", slug: "girone-b", name: "Girone B", sortOrder: 2 },
  ],
  groupMemberships: [
    { id: "gm-a-fer", groupId: "group-a", teamId: "ferrovia", seed: 1 },
    { id: "gm-a-r21", groupId: "group-a", teamId: "rione-21", seed: 2 },
    { id: "gm-a-sth", groupId: "group-a", teamId: "southside", seed: 3 },
    { id: "gm-b-not", groupId: "group-b", teamId: "notturni", seed: 1 },
    { id: "gm-b-lr", groupId: "group-b", teamId: "linea-rossa", seed: 2 },
    { id: "gm-b-rnd", groupId: "group-b", teamId: "randagi", seed: 3 },
  ],
  teams,
  players,
  rosterEntries,
  matches,
  sponsors: [
    { id: "sponsor-offgrid", name: "OFFGRID", tier: "main", isActive: true },
    { id: "sponsor-courtside", name: "COURTSIDE", tier: "official", isActive: true },
    { id: "sponsor-nightshift", name: "NIGHTSHIFT", tier: "official", isActive: true },
    { id: "sponsor-local-01", name: "LOCAL / 01", tier: "supporter", isActive: true },
  ],
  announcements: [
    { id: "announcement-1", title: "Check-in roster", body: "Presentarsi al desk almeno 30 minuti prima della prima palla a due.", severity: "important", startsAt: "2026-09-03T15:00:00+02:00", isPublished: true },
  ],
  program: [
    { time: "16:00", title: "Gates + check-in", note: "Roster e warm-up" },
    { time: "16:45", title: "Group stage", note: "Due court, no pause" },
    { time: "19:20", title: "Knockout", note: "Formula in conferma" },
    { time: "21:30", title: "Final run", note: "1v1, 3PT, 3v3 final" },
  ],
  updatedAt: "2026-09-03T18:18:18+02:00",
};

function createSnapshot(): TournamentSnapshot {
  const clockUpdatedAt = new Date().toISOString();
  return {
    ...baseSnapshot,
    matches: baseSnapshot.matches.map((match) => match.status === "live" ? { ...match, timing: { ...match.timing, clockUpdatedAt } } : match),
    updatedAt: clockUpdatedAt,
  };
}

export class DemoTournamentRepository implements TournamentRepository {
  async getTournamentSnapshot(): Promise<TournamentSnapshot> {
    return createSnapshot();
  }

  async getHomepageData(): Promise<TournamentSnapshot> {
    return this.getTournamentSnapshot();
  }

  async getMatchById(matchId: string): Promise<Match | null> {
    return createSnapshot().matches.find((match) => match.id === matchId) ?? null;
  }

  async getTeamBySlug(teamSlug: string): Promise<Team | null> {
    return teams.find((team) => team.slug === teamSlug) ?? null;
  }
}
