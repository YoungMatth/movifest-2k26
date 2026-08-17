import type { Metadata } from "next";
import Link from "next/link";
import { RealtimeBroadcastMatch } from "@/components/live/realtime-match";
import { MatchCard } from "@/components/tournament/match-card";
import { PageHero } from "@/components/tournament/page-hero";
import { ArrowRightIcon } from "@/components/ui/icons";
import { getTournamentRepository } from "@/lib/data";
import { isLiveMatchStatus, isUpcomingMatchStatus } from "@/lib/domain/tournament";
import styles from "@/app/public-pages.module.css";

export const metadata: Metadata = {
  title: "Live",
  description: "Punteggio, cronometro, falli e stato delle partite live di MOVIFEST 2K26.",
};

export default async function LivePage() {
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  const liveMatches = snapshot.matches
    .filter((match) => isLiveMatchStatus(match.status))
    .sort((first, second) => new Date(first.scheduledAt).getTime() - new Date(second.scheduledAt).getTime());
  const nextMatch = snapshot.matches
    .filter((match) => isUpcomingMatchStatus(match.status))
    .sort((first, second) => new Date(first.scheduledAt).getTime() - new Date(second.scheduledAt).getTime())[0];
  const announcement = snapshot.announcements.find((item) => item.isPublished);

  return (
    <main className={styles.page} id="main-content">
      <PageHero index="01" intro="Il campo, senza rumore intorno. Punteggio, clock, falli e possesso dalla fonte ufficiale." kicker="Broadcast center" signal={liveMatches.length > 0 ? `${liveMatches.length} court live` : "In attesa"} title="Live" />

      <section className={styles.darkSection} aria-labelledby="live-now-title">
        <div className={styles.sectionIntro}>
          <span>01 / Adesso</span>
          <h2 id="live-now-title">Sul cemento.</h2>
          <p>Il clock visibile viene derivato localmente dall’ultimo stato autorevole: nessuna scrittura al database ogni secondo.</p>
        </div>

        {announcement ? <aside className={styles.announcement}><span>Announcement / {announcement.severity}</span><p><strong>{announcement.title}.</strong> {announcement.body}</p></aside> : null}

        {liveMatches.length > 0 ? (
          <div className={styles.liveStack}>
            {liveMatches.map((match) => <RealtimeBroadcastMatch courts={snapshot.courts} groups={snapshot.groups} initialMatch={match} key={match.id} showDetailLink teams={snapshot.teams} />)}
          </div>
        ) : (
          <div className={styles.emptyState} role="status">
            <strong>Nessun match live.</strong>
            <p>Il live si attiverà quando il tavolo ufficiale avvia una partita. Il prossimo appuntamento resta disponibile qui sotto.</p>
          </div>
        )}

        {nextMatch ? (
          <div className={styles.nextPanel}>
            <span>Next up / chiamata campo</span>
            <h2>La prossima.</h2>
            <MatchCard courts={snapshot.courts} groups={snapshot.groups} match={nextMatch} teams={snapshot.teams} />
          </div>
        ) : (
          <div className={styles.nextPanel}>
            <span>Schedule status</span>
            <h2>Programma chiuso.</h2>
            <p>Non ci sono altre partite pubblicate. Controlla gli annunci ufficiali per eventuali aggiornamenti.</p>
            <Link className={styles.textLink} href="/matches">Vedi tutti i risultati <ArrowRightIcon /></Link>
          </div>
        )}
      </section>

      <section className={styles.orangeSection} aria-label="Regole operative del match">
        <div className={styles.rulesStrip}>
          <div><span>Regulation</span><strong>09:00 run</strong></div>
          <div><span>Early win</span><strong>First to 21</strong></div>
          <div><span>Overtime</span><strong>First +2</strong></div>
          <div><span>Shot clock</span><strong>14 sec</strong></div>
        </div>
      </section>
    </main>
  );
}
