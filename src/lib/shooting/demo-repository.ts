import type { ShootingContestRepository } from "@/lib/shooting/repository";
import type { ShootingContestFeed, ShootingParticipant, ShootingPublicFeed } from "@/lib/shooting/types";

const participants: ShootingParticipant[] = [
  { id: "dario", playerId: "p-fer-01", displayName: "Dario Ferri", teamName: "Ferrovia", teamShortName: "FER", isGuest: false, sortOrder: 1, status: "active" },
  { id: "malik", playerId: "p-r21-01", displayName: "Malik Costa", teamName: "Rione 21", teamShortName: "R21", isGuest: false, sortOrder: 2, status: "active" },
  { id: "alessandro", playerId: "p-lir-03", displayName: "Alessandro Della Palma", teamName: "Linea Rossa", teamShortName: "LR", isGuest: false, sortOrder: 3, status: "active" },
  { id: "nicolo", playerId: "p-cfa-02", displayName: "Nicolò Maria Ferretti", teamName: "Circolo Ferroviario Adriatico", teamShortName: "CFA", isGuest: false, sortOrder: 4, status: "active" },
  { id: "amir", playerId: "p-not-01", displayName: "Amir Valli", teamName: "Notturni", teamShortName: "NOT", isGuest: false, sortOrder: 5, status: "active" },
  { id: "guest", displayName: "Tommaso “No Look” Evangelisti", teamName: "Playground Porto Vecchio All-Stars", isGuest: true, sortOrder: 6, status: "active" },
];

const activeFeed: ShootingContestFeed = {
  contest: { id: "demo-3pt", tournamentId: "movifest-2k26", slug: "movifest-3pt-open", name: "MOVIFEST 3PT CONTEST", scheduledAt: "2026-09-03T21:30:00+02:00", status: "live", activeRoundId: "final", currentRunId: "run-alessandro", version: 12, startedAt: "2026-09-03T21:31:00+02:00", updatedAt: "2026-09-03T21:52:00+02:00" },
  rounds: [
    { id: "qualifying", name: "Qualifying", label: "QUALIFYING", sequence: 1, status: "complete", advancingCount: 4, scoringMode: "simple", completedAt: "2026-09-03T21:45:00+02:00" },
    { id: "final", name: "Final", label: "FINAL", sequence: 2, status: "active", scoringMode: "detailed", openedAt: "2026-09-03T21:48:00+02:00" },
  ],
  participants,
  entries: [
    ...participants.map((participant, index) => ({ id: `q-${participant.id}`, roundId: "qualifying", participantId: participant.id, seedOrder: index + 1, qualificationState: (index < 4 ? "qualified" : index > 3 ? "eliminated" : "waiting") as "qualified" | "eliminated" | "waiting", ...(index < 4 ? { confirmedRank: index + 1 } : {}) })),
    ...participants.slice(0, 4).map((participant, index) => ({ id: `f-${participant.id}`, roundId: "final", participantId: participant.id, seedOrder: index + 1, qualificationState: "waiting" as const })),
  ],
  runs: [
    ...[21, 18, 17, 16, 12, 12].map((score, index) => ({ id: `q-run-${index}`, roundId: "qualifying", roundEntryId: `q-${participants[index]!.id}`, participantId: participants[index]!.id, runType: "primary" as const, sequence: 1, status: "complete" as const, score, revision: 2 })),
    { id: "run-dario", roundId: "final", roundEntryId: "f-dario", participantId: "dario", runType: "primary", sequence: 1, status: "complete", score: 18, revision: 2 },
    { id: "run-malik", roundId: "final", roundEntryId: "f-malik", participantId: "malik", runType: "primary", sequence: 1, status: "complete", score: 18, revision: 2 },
    { id: "run-alessandro", roundId: "final", roundEntryId: "f-alessandro", participantId: "alessandro", runType: "primary", sequence: 1, status: "live", revision: 1 },
  ],
  updatedAt: "2026-09-03T21:52:00+02:00",
};

const publicFeed: ShootingPublicFeed = {
  featured: activeFeed,
  upcoming: [{ contestId: "late-entry", name: "3PT LATE ENTRY · DEMO", scheduledAt: "2026-09-03T22:15:00+02:00", status: "upcoming" }],
  archive: [{ contestId: "winner-demo", name: "3PT WINNER REHEARSAL · DEMO", scheduledAt: "2026-08-18T20:00:00+02:00", status: "complete", winner: { participantId: "eli", displayName: "Eli Ventura", teamName: "Rione 21", teamShortName: "R21", score: 21 } }],
  updatedAt: activeFeed.updatedAt,
};

export class DemoShootingContestRepository implements ShootingContestRepository {
  async getPublicFeed(): Promise<ShootingPublicFeed> {
    return structuredClone(publicFeed);
  }
}
