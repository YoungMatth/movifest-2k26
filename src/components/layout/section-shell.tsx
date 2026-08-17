import Link from "next/link";
import { ArrowRightIcon, ArrowUpRightIcon, BallIcon } from "@/components/ui/icons";
import { getTournamentArea, tournamentAreas, type TournamentAreaId } from "@/lib/navigation";
import styles from "./section-shell.module.css";

export function SectionShell({ areaId }: { areaId: TournamentAreaId }) {
  const area = getTournamentArea(areaId);

  return (
    <main className={styles.shell} id="main-content">
      <section className={styles.hero} aria-labelledby="section-title">
        <div className={styles.grid} aria-hidden="true" />
        <div className={styles.topline}>
          <span>MOVIFEST 2K26</span>
          <span>Route / {area.index}</span>
          <span>03.09.26</span>
        </div>
        <div className={styles.copy}>
          <p className={styles.kicker}><span>Area {area.index}</span> M0.5 / route ready</p>
          <h1 id="section-title">{area.label}</h1>
          <p className={styles.description}>{area.description}</p>
          <div className={styles.actions}>
            {area.previewHref ? (
              <Link className={styles.primaryAction} href={area.previewHref}>
                Vedi l’anteprima <ArrowRightIcon />
              </Link>
            ) : null}
            <Link className={styles.secondaryAction} href="/">
              Torna alla home <ArrowUpRightIcon />
            </Link>
          </div>
        </div>
        <div className={styles.marker} aria-hidden="true">
          <BallIcon />
          <span>{area.index}</span>
        </div>
      </section>

      <section className={styles.handoff} aria-labelledby="handoff-title">
        <div>
          <span className={styles.handoffIndex}>M1 / NEXT</span>
          <h2 id="handoff-title">La struttura è pronta. I dati reali arrivano in M1.</h2>
        </div>
        <p>
          Questa è una destinazione leggera per rendere chiara l’architettura multipagina senza anticipare le funzioni del prossimo milestone.
        </p>
      </section>

      <nav className={styles.directory} aria-label="Altre aree del torneo">
        {tournamentAreas.map((item) => (
          <Link href={item.href} key={item.id} aria-current={item.id === area.id ? "page" : undefined}>
            <span>{item.index}</span>
            <strong>{item.label}</strong>
            <ArrowUpRightIcon />
          </Link>
        ))}
      </nav>
    </main>
  );
}

