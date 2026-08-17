import Link from "next/link";
import styles from "./state.module.css";

export default function NotFound() {
  return (
    <main className={styles.errorState}>
      <span className={styles.stateCode}>AIR<br />BALL</span>
      <div>
        <p className={styles.stateKicker}>Fuori campo / 404</p>
        <h1>Questa pagina non va a referto.</h1>
        <p>Il link potrebbe essere cambiato o la partita non è ancora stata pubblicata.</p>
        <Link href="/">Torna al playground →</Link>
      </div>
    </main>
  );
}

