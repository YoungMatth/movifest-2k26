import Link from "next/link";
import { ArrowLeftIcon } from "@/components/ui/icons";
import styles from "./tournament.module.css";

interface PageHeroProps {
  index: string;
  kicker: string;
  title: string;
  intro: string;
  signal?: string;
  backHref?: string;
  backLabel?: string;
}

export function PageHero({ index, kicker, title, intro, signal, backHref, backLabel }: PageHeroProps) {
  return (
    <header className={styles.pageHero}>
      <div className={styles.heroGrid} aria-hidden="true" />
      <div className={styles.pageHeroMeta}>
        <span>{index} / 08</span>
        <span>{kicker}</span>
        {signal ? <strong><i /> {signal}</strong> : <span>03.09.26</span>}
      </div>
      {backHref && backLabel ? <Link className={styles.backLink} href={backHref}><ArrowLeftIcon /> {backLabel}</Link> : null}
      <h1 className={title.length > 8 ? styles.longTitle : undefined}>{title}</h1>
      <p>{intro}</p>
    </header>
  );
}
