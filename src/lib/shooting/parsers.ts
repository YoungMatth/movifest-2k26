import {
  SHOOTING_CONTEST_STATUSES,
  SHOOTING_QUALIFICATION_STATES,
  SHOOTING_ROUND_STATUSES,
  SHOOTING_RUN_STATUSES,
  type DetailedScoringConfig,
  type ShootingAdminDashboard,
  type ShootingAuditEvent,
  type ShootingCandidatePlayer,
  type ShootingContestFeed,
  type ShootingContestStatus,
  type ShootingPublicFeed,
  type ShootingRoundConfiguration,
  type ShootingScoringConfig,
  type ShootingWinner,
} from "@/lib/shooting/types";

export class ShootingDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShootingDataError";
  }
}

type Row = Record<string, unknown>;
const row = (value: unknown, label: string): Row => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ShootingDataError(`Invalid ${label} in the official 3PT response.`);
  return value as Row;
};
const array = (value: unknown, label: string): unknown[] => {
  if (!Array.isArray(value)) throw new ShootingDataError(`Invalid ${label} in the official 3PT response.`);
  return value;
};
const string = (value: unknown, label: string): string => {
  if (typeof value !== "string" || !value) throw new ShootingDataError(`Invalid ${label} in the official 3PT response.`);
  return value;
};
const optionalString = (value: unknown): string | undefined => typeof value === "string" && value ? value : undefined;
const integer = (value: unknown, label: string, minimum = 0): number => {
  if (typeof value !== "number" || !Number.isInteger(value) || value < minimum) throw new ShootingDataError(`Invalid ${label} in the official 3PT response.`);
  return value;
};
const optionalInteger = (value: unknown): number | undefined => typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
const boolean = (value: unknown, label: string): boolean => {
  if (typeof value !== "boolean") throw new ShootingDataError(`Invalid ${label} in the official 3PT response.`);
  return value;
};
function enumValue<T extends string>(value: unknown, values: readonly T[], label: string): T {
  if (typeof value !== "string" || !values.includes(value as T)) throw new ShootingDataError(`Invalid ${label} in the official 3PT response.`);
  return value as T;
}

function parseWinner(value: unknown): ShootingWinner | undefined {
  if (value === null || value === undefined) return undefined;
  const data = row(value, "winner");
  return {
    participantId: string(data.participantId, "winner participant"),
    displayName: string(data.displayName, "winner name"),
    ...(optionalString(data.teamName) ? { teamName: optionalString(data.teamName) } : {}),
    ...(optionalString(data.teamShortName) ? { teamShortName: optionalString(data.teamShortName) } : {}),
    ...(optionalInteger(data.score) !== undefined ? { score: optionalInteger(data.score) } : {}),
  };
}

export function parseShootingContestFeed(value: unknown): ShootingContestFeed {
  const payload = row(value, "contest feed");
  const contest = row(payload.contest, "contest");
  return {
    contest: {
      id: string(contest.id, "contest id"),
      tournamentId: string(contest.tournamentId, "contest tournament"),
      slug: string(contest.slug, "contest slug"),
      name: string(contest.name, "contest name"),
      scheduledAt: string(contest.scheduledAt, "contest schedule"),
      status: enumValue(contest.status, SHOOTING_CONTEST_STATUSES, "contest status"),
      ...(optionalString(contest.activeRoundId) ? { activeRoundId: optionalString(contest.activeRoundId) } : {}),
      ...(optionalString(contest.currentRunId) ? { currentRunId: optionalString(contest.currentRunId) } : {}),
      ...(optionalString(contest.winnerParticipantId) ? { winnerParticipantId: optionalString(contest.winnerParticipantId) } : {}),
      version: integer(contest.version, "contest revision", 1),
      ...(optionalString(contest.startedAt) ? { startedAt: optionalString(contest.startedAt) } : {}),
      ...(optionalString(contest.completedAt) ? { completedAt: optionalString(contest.completedAt) } : {}),
      updatedAt: string(contest.updatedAt, "contest update time"),
    },
    rounds: array(payload.rounds, "rounds").map((item) => {
      const data = row(item, "round");
      return {
        id: string(data.id, "round id"), name: string(data.name, "round name"), label: string(data.label, "round label"),
        sequence: integer(data.sequence, "round sequence", 1), status: enumValue(data.status, SHOOTING_ROUND_STATUSES, "round status"),
        ...(optionalInteger(data.advancingCount) !== undefined ? { advancingCount: optionalInteger(data.advancingCount) } : {}),
        scoringMode: enumValue(data.scoringMode, ["simple", "detailed"] as const, "scoring mode"),
        ...(optionalString(data.openedAt) ? { openedAt: optionalString(data.openedAt) } : {}),
        ...(optionalString(data.completedAt) ? { completedAt: optionalString(data.completedAt) } : {}),
      };
    }),
    participants: array(payload.participants, "participants").map((item) => {
      const data = row(item, "participant");
      return {
        id: string(data.id, "participant id"),
        ...(optionalString(data.playerId) ? { playerId: optionalString(data.playerId) } : {}),
        displayName: string(data.displayName, "participant name"),
        ...(optionalString(data.teamName) ? { teamName: optionalString(data.teamName) } : {}),
        ...(optionalString(data.teamShortName) ? { teamShortName: optionalString(data.teamShortName) } : {}),
        isGuest: boolean(data.isGuest, "guest flag"), sortOrder: integer(data.sortOrder, "participant order", 1),
        status: enumValue(data.status, ["active", "withdrawn"] as const, "participant status"),
      };
    }),
    entries: array(payload.entries, "round entries").map((item) => {
      const data = row(item, "round entry");
      return {
        id: string(data.id, "entry id"), roundId: string(data.roundId, "entry round"), participantId: string(data.participantId, "entry participant"),
        seedOrder: integer(data.seedOrder, "entry order", 1), qualificationState: enumValue(data.qualificationState, SHOOTING_QUALIFICATION_STATES, "qualification state"),
        ...(optionalInteger(data.confirmedRank) !== undefined ? { confirmedRank: optionalInteger(data.confirmedRank) } : {}),
        ...(optionalInteger(data.tieResolutionOrder) !== undefined ? { tieResolutionOrder: optionalInteger(data.tieResolutionOrder) } : {}),
      };
    }),
    runs: array(payload.runs, "runs").map((item) => {
      const data = row(item, "run");
      return {
        id: string(data.id, "run id"), roundId: string(data.roundId, "run round"), roundEntryId: string(data.roundEntryId, "run entry"), participantId: string(data.participantId, "run participant"),
        runType: enumValue(data.runType, ["primary", "tie_break"] as const, "run type"), sequence: integer(data.sequence, "run sequence", 1),
        status: enumValue(data.status, SHOOTING_RUN_STATUSES, "run status"), ...(optionalInteger(data.score) !== undefined ? { score: optionalInteger(data.score) } : {}),
        revision: integer(data.revision, "run revision", 1), ...(optionalString(data.startedAt) ? { startedAt: optionalString(data.startedAt) } : {}),
        ...(optionalString(data.completedAt) ? { completedAt: optionalString(data.completedAt) } : {}),
      };
    }),
    ...(parseWinner(payload.winner) ? { winner: parseWinner(payload.winner) } : {}),
    updatedAt: string(payload.updatedAt, "feed update time"),
  };
}

function parseSummary(value: unknown) {
  const data = row(value, "contest summary");
  return {
    contestId: string(data.contestId, "summary contest"), name: string(data.name, "summary name"), scheduledAt: string(data.scheduledAt, "summary schedule"),
    status: enumValue(data.status, SHOOTING_CONTEST_STATUSES, "summary status") as ShootingContestStatus,
    ...(parseWinner(data.winner) ? { winner: parseWinner(data.winner) } : {}),
  };
}

export function parseShootingPublicFeed(value: unknown): ShootingPublicFeed {
  const payload = row(value, "public feed");
  return {
    featured: payload.featured === null ? null : parseShootingContestFeed(payload.featured),
    upcoming: array(payload.upcoming, "upcoming contests").map(parseSummary),
    archive: array(payload.archive, "contest archive").map(parseSummary),
    updatedAt: string(payload.updatedAt, "public feed update time"),
  };
}

function parseScoringConfig(value: unknown): ShootingScoringConfig {
  const data = row(value, "scoring configuration");
  if (Array.isArray(data.units)) {
    const config: DetailedScoringConfig = { units: data.units.map((item) => {
      const unit = row(item, "scoring unit");
      return {
        id: string(unit.id, "unit id"), label: string(unit.label, "unit label"), attempts: integer(unit.attempts, "unit attempts", 1),
        pointValue: integer(unit.pointValue, "unit value"), bonusAttempts: integer(unit.bonusAttempts, "unit bonus attempts"),
        bonusPointValue: integer(unit.bonusPointValue, "unit bonus value"),
      };
    }) };
    return config;
  }
  return { minScore: integer(data.minScore, "minimum score"), maxScore: integer(data.maxScore, "maximum score", 1) };
}

export function parseShootingAdminDashboard(value: unknown): ShootingAdminDashboard {
  const payload = row(value, "admin dashboard");
  return {
    role: enumValue(payload.role, ["director", "scorekeeper"] as const, "staff role"),
    tournamentId: string(payload.tournamentId, "admin tournament"),
    feed: payload.feed === null ? null : parseShootingContestFeed(payload.feed),
    roundConfigurations: array(payload.roundConfigurations, "round configurations").map((item): ShootingRoundConfiguration => {
      const data = row(item, "round configuration");
      return { roundId: string(data.roundId, "configured round"), scoringConfig: parseScoringConfig(data.scoringConfig) };
    }),
    candidatePlayers: array(payload.candidatePlayers, "candidate players").map((item): ShootingCandidatePlayer => {
      const data = row(item, "candidate player");
      return {
        playerId: string(data.playerId, "candidate id"), displayName: string(data.displayName, "candidate name"), teamName: string(data.teamName, "candidate team"),
        teamShortName: string(data.teamShortName, "candidate team code"), alreadyParticipant: boolean(data.alreadyParticipant, "candidate state"),
      };
    }),
    audit: array(payload.audit, "shooting audit").map((item): ShootingAuditEvent => {
      const data = row(item, "audit event");
      return {
        id: string(data.id, "audit id"), action: string(data.action, "audit action"), actorRole: enumValue(data.actorRole, ["director", "scorekeeper"] as const, "audit role"),
        ...(optionalString(data.reason) ? { reason: optionalString(data.reason) } : {}), delta: row(data.delta, "audit delta"), createdAt: string(data.createdAt, "audit time"),
      };
    }),
  };
}

