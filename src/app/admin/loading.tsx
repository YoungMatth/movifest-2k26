import styles from "./admin.module.css";

export default function AdminLoading() {
  return (
    <main className={styles.adminState} id="main-content" aria-busy="true">
      <span>CONTROL ROOM / SYNC</span>
      <strong>00</strong>
      <h1>Carico il<br />referto.</h1>
      <p>Verifica sessione, incarico e ultima revisione ufficiale…</p>
    </main>
  );
}

