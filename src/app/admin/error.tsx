"use client";

import Link from "next/link";
import { useEffect } from "react";
import styles from "./admin.module.css";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error("Operator surface unavailable", { name: error.name, digest: error.digest }), [error]);
  return (
    <main className={styles.adminState} id="main-content">
      <span>CONTROL ROOM / ERROR</span>
      <strong>!</strong>
      <h1>Stop.<br />Verifica.</h1>
      <p>Il controllo ufficiale non è disponibile. Nessuna azione è stata inviata.</p>
      <div><button onClick={reset} type="button">Riprova</button><Link href="/admin/login">Nuovo accesso</Link></div>
    </main>
  );
}

