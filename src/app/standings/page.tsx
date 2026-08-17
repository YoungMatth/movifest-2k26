import type { Metadata } from "next";
import { GroupStandings } from "@/components/standings/group-standings";
import { PageHero } from "@/components/tournament/page-hero";
import { getTournamentRepository } from "@/lib/data";
import { getAllGroupStandings } from "@/lib/domain/selectors";
import styles from "@/app/public-pages.module.css";

export const metadata: Metadata = {
  title: "Standings",
  description: "Classifiche ufficiali per tutti i gironi MOVIFEST 2K26.",
};

export default async function StandingsPage() {
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  const standings = getAllGroupStandings(snapshot);

  return (
    <main className={styles.page} id="main-content">
      <PageHero index="03" intro="Vittorie prima. Poi scontro diretto, differenza punti e punti fatti. Ogni gruppo resta configurabile." kicker="Official group tables" title="Standings" />
      <section className={styles.paperSection} aria-labelledby="standings-page-title">
        <div className={styles.sectionIntro}>
          <span>Group stage / aggiornamento automatico</span>
          <h2 id="standings-page-title">Ogni punto pesa.</h2>
          <p>La formula di qualificazione non è ancora pubblicata: le classifiche mostrano il ranking corrente senza inventare tagli o posti qualificati.</p>
        </div>

        {standings.length > 0 ? (
          <div className={styles.standingsList}>
            {standings.map(({ group, rows }) => <GroupStandings groupName={group.name} key={group.id} rows={rows} teams={snapshot.teams} />)}
          </div>
        ) : (
          <div className={styles.emptyState} role="status"><strong>Gironi non pubblicati.</strong><p>Le classifiche compariranno quando la struttura ufficiale sarà disponibile.</p></div>
        )}
      </section>
    </main>
  );
}
