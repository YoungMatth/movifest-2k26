import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RealtimeBroadcastMatch } from "@/components/live/realtime-match";
import { MatchCard } from "@/components/tournament/match-card";
import { PageHero } from "@/components/tournament/page-hero";
import { ArrowRightIcon } from "@/components/ui/icons";
import { getTournamentRepository } from "@/lib/data";
import { findCourt, findTeam, formatMatchTime, getParticipant } from "@/lib/domain/tournament";
import { matchStatusLabel } from "@/lib/domain/rules";
import styles from "@/app/public-pages.module.css";

interface MatchPageProps {
  params: Promise<{ id: string }>;
}

export async function generateStaticParams() {
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  return snapshot.matches.map((match) => ({ id: match.id }));
}

export async function generateMetadata({ params }: MatchPageProps): Promise<Metadata> {
  const { id } = await params;
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  const match = snapshot.matches.find((candidate) => candidate.id === id);
  if (!match) return { title: "Match non trovato" };
  const home = findTeam(snapshot.teams, getParticipant(match, "home").teamId);
  const away = findTeam(snapshot.teams, getParticipant(match, "away").teamId);
  return { title: `${home.shortName} vs ${away.shortName}` };
}

export default async function MatchCenterPage({ params }: MatchPageProps) {
  const { id } = await params;
  const snapshot = await getTournamentRepository().getTournamentSnapshot();
  const match = snapshot.matches.find((candidate) => candidate.id === id);
  if (!match) notFound();

  const homeParticipant = getParticipant(match, "home");
  const awayParticipant = getParticipant(match, "away");
  const home = findTeam(snapshot.teams, homeParticipant.teamId);
  const away = findTeam(snapshot.teams, awayParticipant.teamId);
  const court = findCourt(snapshot.courts, match.courtId);
  const group = match.groupId ? snapshot.groups.find((candidate) => candidate.id === match.groupId) : undefined;
  const nearbyMatches = snapshot.matches
    .filter((candidate) => candidate.id !== match.id)
    .sort((first, second) => Math.abs(new Date(first.scheduledAt).getTime() - new Date(match.scheduledAt).getTime()) - Math.abs(new Date(second.scheduledAt).getTime() - new Date(match.scheduledAt).getTime()))
    .slice(0, 2);
  const intro = match.status === "finished"
    ? `Finale ufficiale: ${home.name} ${homeParticipant.score}, ${away.name} ${awayParticipant.score}.`
    : match.status === "scheduled" || match.status === "ready"
      ? `Tip-off previsto alle ${formatMatchTime(match.scheduledAt)} su ${court.name}.`
      : "Punteggio, clock e stato operativo dalla superficie live del torneo.";

  return (
    <main className={styles.page} id="main-content">
      <PageHero backHref="/matches" backLabel="Tutti i match" index="02" intro={intro} kicker={`${home.shortName} / ${away.shortName}`} signal={matchStatusLabel(match.status)} title={`${home.shortName} vs ${away.shortName}`} />

      <section className={styles.darkSection} aria-label="Match center">
        <RealtimeBroadcastMatch courts={snapshot.courts} groups={snapshot.groups} initialMatch={match} teams={snapshot.teams} />
      </section>

      <section className={styles.paperSection} aria-labelledby="match-context-title">
        <div className={styles.sectionIntro}>
          <span>Competition context</span>
          <h2 id="match-context-title">Dentro il match.</h2>
          <p>Stato e risultato sono ufficiali solo quando pubblicati. Il cronometro live è derivato dall’ultimo aggiornamento autorevole.</p>
        </div>
        <div className={styles.contextGrid}>
          <div><span>Stage / group</span><strong>{group?.name ?? match.roundLabel}</strong></div>
          <div><span>Court</span><strong>{court.name}</strong></div>
          <div><span>Scheduled</span><strong>{formatMatchTime(match.scheduledAt)}</strong></div>
          <div><span>Winner</span><strong>{match.winnerTeamId ? findTeam(snapshot.teams, match.winnerTeamId).shortName : "—"}</strong></div>
        </div>
      </section>

      <section className={styles.orangeSection} aria-labelledby="nearby-title">
        <div className={styles.sectionIntro}>
          <span>Schedule flow</span>
          <h2 id="nearby-title">Prima. Dopo.</h2>
          <p>Continua nel programma senza perdere il contesto del court.</p>
        </div>
        {nearbyMatches.length > 0 ? <div className={styles.matchStack}>{nearbyMatches.map((nearby) => <MatchCard compact courts={snapshot.courts} groups={snapshot.groups} key={nearby.id} match={nearby} teams={snapshot.teams} />)}</div> : null}
        <Link className={styles.textLink} href="/matches">Programma completo <ArrowRightIcon /></Link>
      </section>
    </main>
  );
}
