import styles from "./state.module.css";

export default function Loading() {
  return (
    <main className={styles.loading} aria-busy="true" aria-label="Caricamento del torneo">
      <div className={styles.loadingTop}><span>MF//26</span><span>Loading court feed</span></div>
      <div className={styles.loadingWord}>GAME<br />LOADING</div>
      <div className={styles.loadingBar}><span /></div>
      <p>Sincronizzazione punteggi, squadre e programma…</p>
    </main>
  );
}

