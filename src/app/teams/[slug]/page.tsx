import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MatchCard } from "@/components/tournament/match-card";
import { getTournamentRepository } from "@/lib/data";
import { getPlayersForTeam } from "@/lib/domain/tournament";
import { getMatchesForTeam, getNextMatchForTeam, getTeamStanding } from "@/lib/domain/selectors";
import { getShootingContestRepository } from "@/lib/shooting";
import styles from "@/app/public-pages.module.css";

interface TeamPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  return snapshot.teams.map((team) => ({ slug: team.slug }));
}

export async function generateMetadata({ params }: TeamPageProps): Promise<Metadata> {
  const { slug } = await params;
  const team = await getTournamentRepository().getTeamBySlug(slug);
  return { title: team ? team.name : "Team non trovato" };
}

export default async function TeamDetailPage({ params }: TeamPageProps) {
  const { slug } = await params;
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  const team = snapshot.teams.find((candidate) => candidate.slug === slug);
  if (!team) notFound();

  const roster = getPlayersForTeam(snapshot.players, snapshot.rosterEntries, team.id).sort((first, second) => first.number - second.number);
  const record = getTeamStanding(snapshot, team.id);
  const teamMatches = getMatchesForTeam(snapshot.matches, team.id);
  const nextMatch = getNextMatchForTeam(snapshot.matches, team.id);
  const completed = teamMatches.filter((match) => match.status === "finished").reverse();
  let shootingParticipants: { id: string; displayName: string }[] = [];
  try {
    const shootingFeed = await getShootingContestRepository().getPublicFeed();
    shootingParticipants = shootingFeed.featured?.participants
      .filter((participant) => participant.teamName === team.name)
      .map(({ id, displayName }) => ({ id, displayName })) ?? [];
  } catch {
    shootingParticipants = [];
  }

  return (
    <main className={styles.page} id="main-content">
      <header className={styles.profileHero} style={{ "--team-color": team.primaryColor } as React.CSSProperties}>
        <div className={styles.profileMeta}><span>Team profile / {record?.group.name ?? "Stage TBC"}</span><span>{team.city}</span></div>
        <h1>{team.name}</h1>
        <span className={styles.profileMark}>{team.mark}</span>
      </header>

      <section className={styles.paperSection} aria-labelledby="record-title">
        <div className={styles.sectionIntro}>
          <span>Current record</span>
          <h2 id="record-title">Numeri ufficiali.</h2>
          <p>Il record viene calcolato dai match finalizzati del girone, con lo stesso motore usato dalla classifica generale.</p>
        </div>
        <div className={styles.recordStrip}>
          <div><span>Played</span><strong>{record?.standing.played ?? 0}</strong></div>
          <div><span>Wins</span><strong>{record?.standing.wins ?? 0}</strong></div>
          <div><span>Losses</span><strong>{record?.standing.losses ?? 0}</strong></div>
          <div><span>PF / PA</span><strong>{record ? `${record.standing.pointsFor}/${record.standing.pointsAgainst}` : "0/0"}</strong></div>
        </div>
      </section>

      <section className={styles.darkSection} aria-labelledby="roster-title">
        <div className={styles.sectionIntro}>
          <span>Approved roster / {roster.length}</span>
          <h2 id="roster-title">La crew.</h2>
          <p>Solo i giocatori pubblicati e approvati compaiono nel profilo pubblico.</p>
        </div>
        {roster.length > 0 ? <div className={styles.roster}>{roster.map((player) => <div className={styles.rosterRow} key={player.id}><span>#{String(player.number).padStart(2, "0")}</span><strong>{player.displayName}</strong><small>{player.city}</small></div>)}</div> : <div className={styles.emptyState} role="status"><strong>Roster in verifica.</strong><p>I nomi verranno pubblicati dopo l’approvazione ufficiale.</p></div>}
      </section>

      {shootingParticipants.length ? <section className={styles.sideEventCallout} aria-labelledby="team-3pt-title"><span>3PT CONTEST / CREW ENTRY</span><h2 id="team-3pt-title">From the arc.</h2><p>{shootingParticipants.map((participant) => participant.displayName).join(" · ")} {shootingParticipants.length === 1 ? "rappresenta" : "rappresentano"} {team.name} nel 3PT Contest.</p><Link href="/contests/3pt">Apri il contest →</Link></section> : null}

      <section className={styles.orangeSection} aria-labelledby="team-next-title">
        <div className={styles.sectionIntro}>
          <span>Call time</span>
          <h2 id="team-next-title">Prossima palla.</h2>
          <p>La prossima partita pubblicata per {team.name}, con court e stato aggiornati.</p>
        </div>
        {nextMatch ? <MatchCard compact courts={snapshot.courts} groups={snapshot.groups} match={nextMatch} teams={snapshot.teams} /> : <div className={styles.emptyState} role="status"><strong>Nessun match futuro.</strong><p>Controlla il programma generale per gli aggiornamenti della fase successiva.</p></div>}
      </section>

      <section className={styles.paperSection} aria-labelledby="team-results-title">
        <div className={styles.sectionIntro}>
          <span>Completed / {completed.length}</span>
          <h2 id="team-results-title">Risultati.</h2>
          <p>Solo finali ufficiali: nessun punteggio provvisorio entra nel record.</p>
        </div>
        {completed.length > 0 ? <div className={styles.matchStack}>{completed.map((match) => <MatchCard compact courts={snapshot.courts} groups={snapshot.groups} key={match.id} match={match} teams={snapshot.teams} />)}</div> : <div className={styles.emptyState} role="status"><strong>Nessun risultato.</strong><p>La cronologia si popolerà dopo il primo match finalizzato.</p></div>}
      </section>
    </main>
  );
}
