import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/tournament/page-hero";
import { ArrowRightIcon } from "@/components/ui/icons";
import { getTournamentRepository } from "@/lib/data";
import { getPlayersForTeam } from "@/lib/domain/tournament";
import { getTeamStanding } from "@/lib/domain/selectors";
import styles from "@/app/public-pages.module.css";

export const metadata: Metadata = {
  title: "Teams",
  description: "Squadre, record e roster del MOVIFEST 2K26 — 3v3 OPEN.",
};

export default async function TeamsPage() {
  const snapshot = await getTournamentRepository().getTournamentSnapshot();

  return (
    <main className={styles.page} id="main-content">
      <PageHero index="04" intro="Crew, città, record e roster. Entra nel profilo di ogni squadra per vedere il suo percorso completo." kicker="Open roster" title="Teams" />
      <section className={styles.darkSection} aria-labelledby="teams-page-title">
        <div className={styles.sectionIntro}>
          <span>Directory / {snapshot.teams.length} crew</span>
          <h2 id="teams-page-title">Identità in campo.</h2>
          <p>Il numero di team non è fissato nel codice: questa directory cresce con la configurazione ufficiale del torneo.</p>
        </div>

        {snapshot.teams.length > 0 ? (
          <div className={styles.teamsGrid}>
            {snapshot.teams.map((team) => {
              const record = getTeamStanding(snapshot, team.id);
              const roster = getPlayersForTeam(snapshot.players, snapshot.rosterEntries, team.id);
              return (
                <Link className={styles.teamCard} href={`/teams/${team.slug}`} key={team.id} style={{ "--team-color": team.primaryColor } as React.CSSProperties}>
                  <div className={styles.teamCardTop}><span>{record?.group.name ?? "Stage TBC"}</span><span>{roster.length} player</span></div>
                  <div><span className={styles.teamCardMark}>{team.mark}</span><h2>{team.name}</h2></div>
                  <div className={styles.teamCardBottom}>
                    <span>{team.city}</span>
                    <span className={styles.teamCardRecord}>{record?.standing.wins ?? 0}–{record?.standing.losses ?? 0}<small>record</small></span>
                    <ArrowRightIcon />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : <div className={styles.emptyState} role="status"><strong>Nessuna crew pubblicata.</strong><p>Le squadre compariranno quando i roster saranno approvati.</p></div>}
      </section>
    </main>
  );
}
