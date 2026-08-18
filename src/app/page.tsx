import Link from "next/link";
import { EventCountdown } from "@/components/home/event-countdown";
import { MatchRail } from "@/components/home/match-rail";
import { PredictionPromo } from "@/components/home/prediction-promo";
import { ThreePointPromo } from "@/components/home/three-point-promo";
import { TournamentDirectory } from "@/components/home/tournament-directory";
import { LiveGameEmpty } from "@/components/live/live-game";
import { RealtimeEventStatusBar, RealtimeLiveGame } from "@/components/live/realtime-match";
import { GroupStandings } from "@/components/standings/group-standings";
import { ArrowRightIcon, ArrowUpRightIcon, BallIcon } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/section-heading";
import { getTournamentRepository } from "@/lib/data";
import { getPredictionRepository } from "@/lib/predictions";
import { getShootingContestRepository } from "@/lib/shooting";
import { getAllGroupStandings } from "@/lib/domain/selectors";
import { getPlayersForTeam, isLiveMatchStatus, isUpcomingMatchStatus } from "@/lib/domain/tournament";
import styles from "./page.module.css";

export default async function HomePage() {
  const data = await getTournamentRepository().getHomepageData();
  let predictionFeed;
  let shootingFeed;
  try {
    predictionFeed = await getPredictionRepository().getPublicFeed();
  } catch {
    predictionFeed = undefined;
  }
  try {
    shootingFeed = await getShootingContestRepository().getPublicFeed();
  } catch {
    shootingFeed = undefined;
  }
  const featuredMatch = data.matches.find((match) => isLiveMatchStatus(match.status));
  const nextMatch = [...data.matches]
    .filter((match) => isUpcomingMatchStatus(match.status))
    .sort((first, second) => new Date(first.scheduledAt).getTime() - new Date(second.scheduledAt).getTime())[0];
  const feedMatches = [...data.matches]
    .sort((first, second) => new Date(first.scheduledAt).getTime() - new Date(second.scheduledAt).getTime())
    .slice(-5);
  const featuredGroup = getAllGroupStandings(data)[0];

  return (
    <main id="main-content">
      <RealtimeEventStatusBar courts={data.courts} initialLiveMatch={featuredMatch} nextMatch={nextMatch} teams={data.teams} />

      <section className={styles.hero} id="top" aria-labelledby="hero-title">
        <div className={styles.heroGrid} aria-hidden="true" />
        <div className={styles.heroTopline}>
          <span>MOVIFEST 2K26</span>
          <span>03 settembre 2026</span>
          <span>3V3 Open · 9 min / 21</span>
        </div>

        <div className={styles.heroCopy}>
          <div className={styles.heroKicker}>
            <span>3V3</span>
            <p><strong>Basket 3×3 open</strong><small>Streetball tournament / MMXXVI</small></p>
          </div>
          <h1 id="hero-title">
            <span>Il campo</span>
            <span className={styles.outlineWord}>decide.</span>
          </h1>
          <span className={styles.tape}>No excuses / all game</span>
        </div>

        <div className={styles.heroBottom}>
          <div className={styles.heroIntro}>
            <p>Una giornata. Due canestri. Nessun tempo da perdere. Segui punteggi, tabellone e tutto quello che succede sul cemento.</p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryAction} href="/live">Apri il live <ArrowRightIcon /></Link>
              <Link className={styles.textAction} href="/matches">Vedi i matches <ArrowUpRightIcon /></Link>
            </div>
          </div>
          <EventCountdown target={data.tournament.startsAt} />
        </div>

        <div className={styles.heroCourt} aria-hidden="true">
          <span className={styles.courtArc} />
          <span className={styles.courtKey} />
          <span className={styles.courtCross}>×</span>
          <BallIcon />
        </div>
      </section>

      <TournamentDirectory />

      <ThreePointPromo feed={shootingFeed} />

      <PredictionPromo initialFeed={predictionFeed} matches={data.matches} teams={data.teams} tournamentId={data.tournament.id} />

      <section className={styles.liveSection} id="live" aria-labelledby="live-title">
        <SectionHeading
          index="01"
          kicker="Dal campo"
          title="Adesso live"
          inverse
          action={<span className={styles.signal}><i /> Feed ufficiale</span>}
        />
        <div className={styles.liveFrame}>
          {featuredMatch ? <RealtimeLiveGame courts={data.courts} initialMatch={featuredMatch} teams={data.teams} updatedAt={data.updatedAt} /> : <LiveGameEmpty />}
        </div>

        <div className={styles.feedHeader}>
          <p><span>↓</span> Court feed</p>
          <p>Scorri le partite <span>→</span></p>
        </div>
        <MatchRail courts={data.courts} matches={feedMatches} teams={data.teams} />
      </section>

      <section className={styles.rulesBand} aria-label="Regole principali">
        <div className={styles.ruleNumber}>09:00</div>
        <div className={styles.ruleCopy}>
          <span>Regulation / continuous clock</span>
          <h2>Nove minuti.<br /><em>Oppure 21.</em></h2>
          <p>Il cronometro non si ferma. La prima squadra a 21 chiude la partita prima della sirena.</p>
        </div>
        <div className={styles.ruleStamp} aria-hidden="true">
          <span>Fast game</span>
          <BallIcon />
          <span>Hard court</span>
        </div>
      </section>

      <section className={styles.standingsSection} id="gironi" aria-labelledby="standings-title">
        <SectionHeading
          index="02"
          kicker="Group stage"
          title="Ogni punto pesa"
          action={<Link className={styles.inlineAction} href="/standings">Tutte le classifiche <ArrowRightIcon /></Link>}
        />

        <div className={styles.standingsGrid}>
          <aside className={styles.standingsNote}>
            <span>Formula / configurabile</span>
            <p>La classifica si aggiorna dopo ogni finale ufficiale. Vittorie, differenza punti, scontri diretti.</p>
            <strong>TBC <small>qualifica</small></strong>
          </aside>
          <GroupStandings groupName={featuredGroup?.group.name ?? "Gironi"} rows={featuredGroup?.rows ?? []} teams={data.teams} />
        </div>
      </section>

      <section className={styles.teamsSection} id="squadre" aria-labelledby="teams-title">
        <SectionHeading index="03" kicker="Open roster" title="Le crew. Un solo campo." inverse />
        <div className={styles.teamList}>
          {data.teams.map((team, index) => {
            const roster = getPlayersForTeam(data.players, data.rosterEntries, team.id);
            return (
              <Link className={styles.teamRow} href={`/teams/${team.slug}`} key={team.id}>
                <span className={styles.teamIndex}>{String(index + 1).padStart(2, "0")}</span>
                <span className={styles.bigMark} style={{ "--team-color": team.primaryColor } as React.CSSProperties}>{team.mark}</span>
                <div className={styles.teamTitle}>
                  <h3>{team.name}</h3>
                  <span>{team.city}</span>
                </div>
                <p>{roster.map((player) => `#${player.number} ${player.displayName}`).join(" · ")}</p>
                <span className={styles.teamArrow} aria-hidden="true">↗</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className={styles.programSection} id="programma" aria-labelledby="program-title">
        <div className={styles.programIntro}>
          <span>03 / SET / 26</span>
          <h2 id="program-title">Dal check-in<br />all’ultimo tiro.</h2>
          <p>Salva la pagina. Durante l’evento gli orari possono muoversi: il feed live resta la fonte ufficiale.</p>
        </div>
        <ol className={styles.programList}>
          {data.program.map((item, index) => (
            <li key={item.time}>
              <Link href="/matches">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <time>{item.time}</time>
                <div><strong>{item.title}</strong><small>{item.note}</small></div>
                <ArrowUpRightIcon />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.sponsorSection} aria-label="Partner dell'evento">
        <div className={styles.sponsorLabel}>
          <span>Built with the streets</span>
          <span>Official partners / demo</span>
        </div>
        <div className={styles.sponsorRail}>
          {[...data.sponsors, ...data.sponsors].map((sponsor, index) => (
            <span key={`${sponsor.id}-${index}`} data-tier={sponsor.tier}>{sponsor.name}<i>×</i></span>
          ))}
        </div>
      </section>
    </main>
  );
}
