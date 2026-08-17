import type { Metadata } from "next";
import { MatchSchedule } from "@/components/tournament/match-schedule";
import { PageHero } from "@/components/tournament/page-hero";
import { getTournamentRepository } from "@/lib/data";
import styles from "@/app/public-pages.module.css";

export const metadata: Metadata = {
  title: "Matches",
  description: "Calendario, partite live e risultati del MOVIFEST 2K26 — 3v3 OPEN.",
};

export default async function MatchesPage() {
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  const matches = [...snapshot.matches].sort((first, second) => new Date(first.scheduledAt).getTime() - new Date(second.scheduledAt).getTime());

  return (
    <main className={styles.page} id="main-content">
      <PageHero index="02" intro="Ogni chiamata campo, ogni finale, un solo programma ufficiale. Filtra senza perdere il filo del torneo." kicker="Schedule + results" title="Matches" />
      <section className={styles.paperSection} aria-labelledby="schedule-title">
        <div className={styles.sectionIntro}>
          <span>Programma / {matches.length} match pubblicati</span>
          <h2 id="schedule-title">Dal tip-off al final.</h2>
          <p>Gli orari possono cambiare durante l’evento. Stato, court e risultato qui mostrati sono la versione pubblicata dal torneo.</p>
        </div>
        <MatchSchedule courts={snapshot.courts} groups={snapshot.groups} matches={matches} teams={snapshot.teams} />
      </section>
    </main>
  );
}
