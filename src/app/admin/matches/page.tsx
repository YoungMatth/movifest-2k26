import Link from "next/link";
import { AdminBar } from "@/components/admin/admin-bar";
import { requireStaffPage } from "@/lib/auth/staff";
import { getAdminSnapshot } from "@/lib/data/admin-data";
import { findCourt, findTeam, formatMatchTime, getParticipant } from "@/lib/domain/tournament";
import { matchStatusLabel } from "@/lib/domain/rules";
import styles from "@/app/admin/admin.module.css";

export default async function AdminMatchesPage() {
  const session = await requireStaffPage();
  const snapshot = await getAdminSnapshot(session);

  return (
    <main className={styles.adminPage} id="main-content">
      <AdminBar session={session} />
      <section className={styles.listHeading}><span className={styles.sectionCode}>CONTROL ROOM / 01</span><h1>Match<br />queue.</h1><p>Seleziona sempre dal programma ufficiale. Stato e revisione identificano l’ultima versione confermata.</p></section>
      <section className={styles.adminMatchList} aria-label="Partite assegnate">
        {snapshot.matches.map((match) => {
          const home = findTeam(snapshot.teams, getParticipant(match, "home").teamId);
          const away = findTeam(snapshot.teams, getParticipant(match, "away").teamId);
          return (
            <Link data-status={match.status} href={`/admin/matches/${match.id}`} key={match.id}>
              <div><span>{matchStatusLabel(match.status)}</span><time>{formatMatchTime(match.scheduledAt)}</time><small>{findCourt(snapshot.courts, match.courtId).shortName}</small></div>
              <strong>{home.shortName}<i> / </i>{away.shortName}</strong>
              <p>{match.roundLabel}</p>
              <b>REV {String(match.version).padStart(2, "0")} →</b>
            </Link>
          );
        })}
      </section>
    </main>
  );
}

