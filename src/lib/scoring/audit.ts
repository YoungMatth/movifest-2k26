export interface AuditStateDto {
  status: string;
  homeScore: number;
  awayScore: number;
  homeFouls: number;
  awayFouls: number;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function nonNegativeInteger(value: unknown): number | null {
  return Number.isInteger(value) && (value as number) >= 0 ? value as number : null;
}

export function parseAuditState(value: unknown): AuditStateDto | undefined {
  const state = record(value);
  const match = record(state?.match);
  const participants = Array.isArray(state?.participants) ? state.participants : [];
  const home = participants.map(record).find((participant) => participant?.side === "home");
  const away = participants.map(record).find((participant) => participant?.side === "away");
  const homeScore = nonNegativeInteger(home?.score);
  const awayScore = nonNegativeInteger(away?.score);
  const homeFouls = nonNegativeInteger(home?.team_fouls);
  const awayFouls = nonNegativeInteger(away?.team_fouls);

  if (
    typeof match?.status !== "string"
    || homeScore === null
    || awayScore === null
    || homeFouls === null
    || awayFouls === null
  ) return undefined;

  return {
    status: match.status,
    homeScore,
    awayScore,
    homeFouls,
    awayFouls,
  };
}
