import styles from "@/app/state.module.css";

export default function PredictionsLoading() {
  return (
    <main className={styles.loadingPage} id="main-content" aria-busy="true">
      <span>07 / PICK’EM</span><h1>Reading<br />the court.</h1><p>Carichiamo match aperti e classifica ufficiale.</p><div className={styles.loader} aria-hidden="true" />
    </main>
  );
}
