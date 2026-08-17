"use client";

import { useEffect } from "react";
import styles from "./state.module.css";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Official tournament feed unavailable", {
      name: error.name,
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <main className={styles.errorState}>
      <span className={styles.stateCode}>TIME<br />OUT</span>
      <div>
        <p className={styles.stateKicker}>Signal lost / 500</p>
        <h1>Il feed ha perso palla.</h1>
        <p>Il feed ufficiale non è disponibile in questo momento. Nessun punteggio demo è stato mostrato al suo posto.</p>
        <button type="button" onClick={reset}>Riconnetti il feed →</button>
      </div>
    </main>
  );
}
