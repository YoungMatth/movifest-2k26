import Link from "next/link";
import { loginAction } from "@/app/admin/actions";
import styles from "@/app/admin/admin.module.css";

interface LoginPageProps {
  searchParams: Promise<{ error?: string; next?: string; signedOut?: string }>;
}

export default async function AdminLoginPage({ searchParams }: LoginPageProps) {
  const query = await searchParams;
  const next = query.next?.startsWith("/admin") ? query.next : "/admin";

  return (
    <main className={styles.loginPage} id="main-content">
      <section className={styles.loginPoster} aria-labelledby="login-title">
        <div className={styles.adminEyebrow}><span>STAFF ONLY</span><span>03·09·26</span></div>
        <div className={styles.loginMark} aria-hidden="true">21</div>
        <h1 id="login-title">Court<br />control.</h1>
        <p>Accesso riservato a operatori e direttori di MOVIFEST 2K26. Ogni azione viene registrata.</p>
      </section>

      <section className={styles.loginPanel} aria-label="Accesso operatori">
        <span className={styles.sectionCode}>M2B / AUTH</span>
        <h2>Entra al tavolo.</h2>
        {query.error ? <p className={styles.formError} role="alert">{query.error === "access" ? "Account senza un incarico attivo per questo torneo." : "Email o password non valide."}</p> : null}
        {query.signedOut ? <p className={styles.formNotice} role="status">Sessione chiusa in sicurezza.</p> : null}
        <form action={loginAction} className={styles.loginForm}>
          <input name="next" type="hidden" value={next} />
          <label>Email staff<input autoComplete="email" inputMode="email" name="email" required type="email" /></label>
          <label>Password<input autoComplete="current-password" minLength={8} name="password" required type="password" /></label>
          <button type="submit">Accedi al controllo <span>→</span></button>
        </form>
        <p className={styles.loginHelp}>Gli account sono creati dal direttore evento. Nessuna registrazione pubblica.</p>
        <Link className={styles.backPublic} href="/live">← Torna al live pubblico</Link>
      </section>
    </main>
  );
}

