import Link from "next/link";
import { ArrowUpRightIcon } from "@/components/ui/icons";
import { tournamentAreas } from "@/lib/navigation";
import styles from "./tournament-directory.module.css";

export function TournamentDirectory() {
  return (
    <section className={styles.section} id="tournament-index" aria-labelledby="directory-title">
      <div className={styles.intro}>
        <p><span>Index / 08</span> Tutto il torneo</p>
        <h2 id="directory-title">Una mappa.<br />Otto destinazioni.</h2>
        <p className={styles.description}>Live, competizioni, squadre e community: ogni area ha una destinazione dedicata.</p>
      </div>
      <nav className={styles.grid} aria-label="Aree del torneo">
        {tournamentAreas.map((area) => (
          <Link href={area.href} key={area.id} data-live={area.isLive || undefined}>
            <span>{area.index}</span>
            <strong>{area.label}</strong>
            <small>{area.description}</small>
            <ArrowUpRightIcon />
          </Link>
        ))}
      </nav>
    </section>
  );
}
