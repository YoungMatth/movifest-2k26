export type TournamentAreaId =
  | "live"
  | "matches"
  | "standings"
  | "teams"
  | "three-point"
  | "one-on-one"
  | "predictions"
  | "sponsors";

export interface TournamentArea {
  id: TournamentAreaId;
  index: string;
  label: string;
  shortLabel: string;
  href: string;
  description: string;
  previewHref?: string;
  isLive?: boolean;
}

export const tournamentAreas: TournamentArea[] = [
  {
    id: "live",
    index: "01",
    label: "Live",
    shortLabel: "Live",
    href: "/live",
    description: "Punteggi e match center dal campo.",
    previewHref: "/#live",
    isLive: true,
  },
  {
    id: "matches",
    index: "02",
    label: "Matches",
    shortLabel: "Matches",
    href: "/matches",
    description: "Programma, court e risultati ufficiali.",
    previewHref: "/#programma",
  },
  {
    id: "standings",
    index: "03",
    label: "Standings",
    shortLabel: "Standings",
    href: "/standings",
    description: "Gironi, record e differenza punti.",
    previewHref: "/#gironi",
  },
  {
    id: "teams",
    index: "04",
    label: "Teams",
    shortLabel: "Teams",
    href: "/teams",
    description: "Crew, roster e profili giocatore.",
    previewHref: "/#squadre",
  },
  {
    id: "three-point",
    index: "05",
    label: "3PT Contest",
    shortLabel: "3PT",
    href: "/contests/3pt",
    description: "Round e leaderboard del tiro da tre.",
  },
  {
    id: "one-on-one",
    index: "06",
    label: "1V1",
    shortLabel: "1V1",
    href: "/one-on-one",
    description: "Bracket testa a testa sul playground.",
  },
  {
    id: "predictions",
    index: "07",
    label: "Predictions",
    shortLabel: "Picks",
    href: "/predictions",
    description: "Pick’em e classifica dei pronostici.",
  },
  {
    id: "sponsors",
    index: "08",
    label: "Sponsors",
    shortLabel: "Sponsors",
    href: "/sponsors",
    description: "Partner che sostengono il playground.",
  },
];

export function getTournamentArea(id: TournamentAreaId): TournamentArea {
  const area = tournamentAreas.find((candidate) => candidate.id === id);

  if (!area) {
    throw new Error(`Tournament area not found: ${id}`);
  }

  return area;
}

