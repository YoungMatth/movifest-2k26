"use client";

import { useMemo, useState } from "react";
import { MatchCard } from "@/components/tournament/match-card";
import type { Court, Group, Match, Team } from "@/lib/domain/tournament";
import { isLiveMatchStatus, isUpcomingMatchStatus } from "@/lib/domain/tournament";
import styles from "./schedule.module.css";

type ScheduleFilter = "all" | "live" | "upcoming" | "results";

interface MatchScheduleProps {
  matches: Match[];
  teams: Team[];
  groups: Group[];
  courts: Court[];
}

const filters: { id: ScheduleFilter; label: string }[] = [
  { id: "all", label: "Tutte" },
  { id: "live", label: "Live" },
  { id: "upcoming", label: "Prossime" },
  { id: "results", label: "Risultati" },
];

export function MatchSchedule({ matches, teams, groups, courts }: MatchScheduleProps) {
  const [activeFilter, setActiveFilter] = useState<ScheduleFilter>("all");
  const visibleMatches = useMemo(() => matches.filter((match) => {
    if (activeFilter === "live") return isLiveMatchStatus(match.status);
    if (activeFilter === "upcoming") return isUpcomingMatchStatus(match.status);
    if (activeFilter === "results") return match.status === "finished";
    return true;
  }), [activeFilter, matches]);

  return (
    <div>
      <div className={styles.filters} aria-label="Filtra le partite">
        {filters.map((filter) => (
          <button
            aria-pressed={activeFilter === filter.id}
            key={filter.id}
            onClick={() => setActiveFilter(filter.id)}
            type="button"
          >
            {filter.label}
            <span>{matches.filter((match) => filter.id === "all" || (filter.id === "live" && isLiveMatchStatus(match.status)) || (filter.id === "upcoming" && isUpcomingMatchStatus(match.status)) || (filter.id === "results" && match.status === "finished")).length}</span>
          </button>
        ))}
      </div>

      {visibleMatches.length > 0 ? (
        <div className={styles.list}>
          {visibleMatches.map((match) => <MatchCard compact courts={courts} groups={groups} key={match.id} match={match} teams={teams} />)}
        </div>
      ) : (
        <div className={styles.empty} role="status">
          <span>00</span>
          <p><strong>Nessuna partita in questo stato.</strong> Seleziona un altro filtro per vedere il programma completo.</p>
        </div>
      )}
    </div>
  );
}
