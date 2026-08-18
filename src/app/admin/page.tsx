import Link from "next/link";
import { AdminBar } from "@/components/admin/admin-bar";
import { requireStaffPage } from "@/lib/auth/staff";
import { getAdminSnapshot } from "@/lib/data/admin-data";
import { findCourt, findTeam, getParticipant, isLiveMatchStatus } from "@/lib/domain/tournament";
import styles from "./admin.module.css";

export default async function AdminHomePage() {
  const session = await requireStaffPage();
  const snapshot = await getAdminSnapshot(session);
  const active = snapshot.matches.find((match) => isLiveMatchStatus(match.status)) ?? snapshot.matches.find((match) => match.status === "ready");

  return (
    <main className={styles.adminPage} id="main-content">
      <AdminBar session={session} />
      <section className={styles.adminHero}>
        <div><span className={styles.sectionCode}>CONTROL ROOM / 00</span><h1>Game day.<br /><em>Zero doubt.</em></h1></div>
        <p>Un solo stato ufficiale. Conferma il match corretto, mantieni il dispositivo online e registra ogni azione dal bordo campo.</p>
      </section>
      <section className={styles.assignment} aria-labelledby="assignment-title">
        <div className={styles.assignmentTitle}><span>INCARICO ATTIVO</span><h2 id="assignment-title">{active ? active.roundLabel : "Nessun match attivo"}</h2></div>
        {active ? (() => {
          const home = findTeam(snapshot.teams, getParticipant(active, "home").teamId);
          const away = findTeam(snapshot.teams, getParticipant(active, "away").teamId);
          return <div className={styles.assignmentMatch}><span>{findCourt(snapshot.courts, active.courtId).name}</span><strong>{home.shortName} <i>vs</i> {away.shortName}</strong><small>{active.status} · rev {active.version}</small></div>;
        })() : <p>Apri l’elenco partite per verificare il programma pubblicato.</p>}
        <Link className={styles.adminPrimaryLink} href={active ? `/admin/matches/${active.id}` : "/admin/matches"}>{active ? "Apri scorekeeper" : "Apri matches"} <span>→</span></Link>
        <Link className={styles.adminSecondaryLink} href="/admin/contests/3pt">3PT control <span>→</span></Link>
        {session.role === "director" ? <Link className={styles.adminSecondaryLink} href="/admin/predictions">Pick’em control <span>→</span></Link> : null}
      </section>
      <section className={styles.safetyStrip} aria-label="Protocollo operativo">
        <div><span>01</span><strong>Controlla court e crew</strong></div>
        <div><span>02</span><strong>Un comando alla volta</strong></div>
        <div><span>03</span><strong>Conflitto = rileggi</strong></div>
      </section>
    </main>
  );
}
