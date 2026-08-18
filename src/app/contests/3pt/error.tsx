"use client";

import styles from "@/components/shooting/shooting-contest.module.css";

export default function ThreePointError({ reset }: { reset: () => void }) {
  return <main className={styles.errorState} id="main-content"><span>3PT FEED / INTERRUPTED</span><h1>Signal<br />off rim.</h1><p>The official contest state could not be loaded. No demo score has replaced it.</p><button onClick={reset} type="button">Retry official feed</button></main>;
}

