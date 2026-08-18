"use client";

import Link from "next/link";
import styles from "@/app/state.module.css";

export default function PredictionsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className={styles.errorPage} id="main-content">
      <span>07 / FEED INTERRUPTED</span><h1>Pick’em<br />fuori sync.</h1><p>Le tue scelte restano sul server. Riprova la connessione prima di fare un nuovo pick.</p>
      <div className={styles.stateActions}><button onClick={reset} type="button">Riprova</button><Link href="/matches">Apri i match</Link></div>
    </main>
  );
}
