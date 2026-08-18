import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";
import { getActiveRound, getCurrentAndNextShooter, getRoundLeaderboard } from "@/lib/shooting/rules";
import type { ShootingPublicFeed } from "@/lib/shooting/types";
import styles from "./three-point-promo.module.css";

export function ThreePointPromo({ feed }: { feed?: ShootingPublicFeed }) {
  const featured = feed?.featured;
  if (!featured || featured.contest.status === "cancelled" || featured.contest.status === "draft") return null;
  const round = getActiveRound(featured);
  const ranking = round ? getRoundLeaderboard(featured, round.id) : [];
  const leader = ranking.find((row) => row.primaryScore !== undefined);
  const { current } = getCurrentAndNextShooter(featured);
  const live = featured.contest.status === "live";
  const complete = featured.contest.status === "complete" && featured.winner;
  return (
    <section className={styles.module} data-state={featured.contest.status} aria-labelledby="home-3pt-title">
      <div className={styles.target} aria-hidden="true"><i /><i /></div>
      <div className={styles.label}><span>{live ? "LIVE NOW" : complete ? "FINAL" : "COMING UP"}</span><b>3PT</b></div>
      <div className={styles.copy}>
        <span>{round?.label ?? "MOVIFEST SIDE EVENT"}</span>
        <h2 id="home-3pt-title">{complete ? "3PT champion." : live ? "From the arc." : "Next side event."}</h2>
        <p>{complete ? `${featured.winner?.displayName} · ${featured.winner?.score ?? "—"} pts` : live ? `${current?.displayName ?? "Round live"}${leader ? ` · leader ${leader.primaryScore}` : ""}` : `3PT Contest · ${new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(featured.contest.scheduledAt))}`}</p>
      </div>
      <Link href="/contests/3pt">Open contest <ArrowRightIcon /></Link>
    </section>
  );
}

