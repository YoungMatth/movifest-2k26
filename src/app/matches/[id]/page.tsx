import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RealtimeMatchDetail } from "@/components/live/realtime-match";
import { MatchCard } from "@/components/tournament/match-card";
import { ArrowRightIcon } from "@/components/ui/icons";
import { getTournamentRepository } from "@/lib/data";
import { getPredictionRepository } from "@/lib/predictions";
import { PredictionError } from "@/lib/predictions/errors";
import { readPlayerPredictionSession } from "@/lib/predictions/session";
import { findTeam, getParticipant } from "@/lib/domain/tournament";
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

  const predictionRepository = getPredictionRepository();
  const predictionSession = await readPlayerPredictionSession();
  let predictionFeed;
  try {
    predictionFeed = predictionSession
      ? await predictionRepository.getPlayerFeed(predictionSession)
      : await predictionRepository.getPublicFeed();
  } catch (error) {
    if (!(error instanceof PredictionError) || error.status !== 401) throw error;
    predictionFeed = await predictionRepository.getPublicFeed();
  }

  const nearbyMatches = snapshot.matches
    .filter((candidate) => candidate.id !== match.id)
    .sort((first, second) => Math.abs(new Date(first.scheduledAt).getTime() - new Date(match.scheduledAt).getTime()) - Math.abs(new Date(second.scheduledAt).getTime() - new Date(match.scheduledAt).getTime()))
    .slice(0, 2);

  return (
    <main className={styles.page} id="main-content">
      <RealtimeMatchDetail courts={snapshot.courts} groups={snapshot.groups} initialMatch={match} predictionFeed={predictionFeed} teams={snapshot.teams} />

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
