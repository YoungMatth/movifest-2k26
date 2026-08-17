"use client";

import { useEffect } from "react";
import styles from "./state.module.css";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className={styles.errorState}>
      <span className={styles.stateCode}>TIME<br />OUT</span>
      <div>
        <p className={styles.stateKicker}>Signal lost / 500</p>
        <h1>Il feed ha perso palla.</h1>
        <p>I dati live non sono disponibili in questo momento. Riprova: la partita non si ferma qui.</p>
        <button type="button" onClick={reset}>Riconnetti il feed →</button>
      </div>
    </main>
  );
}

