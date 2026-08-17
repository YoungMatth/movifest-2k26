import { notFound } from "next/navigation";
import { AdminBar } from "@/components/admin/admin-bar";
import { Scorekeeper } from "@/components/admin/scorekeeper";
import { requireStaffPage } from "@/lib/auth/staff";
import { getAdminSnapshot, getMatchAudit } from "@/lib/data/admin-data";
import { findCourt } from "@/lib/domain/tournament";
import styles from "@/app/admin/admin.module.css";

export default async function AdminMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaffPage();
  const { id } = await params;
  const snapshot = await getAdminSnapshot(session);
  const match = snapshot.matches.find((candidate) => candidate.id === id);
  if (!match) notFound();
  const audits = await getMatchAudit(id, session);

  return (
    <main className={styles.adminPage} id="main-content">
      <AdminBar session={session} />
      <Scorekeeper audits={audits} court={findCourt(snapshot.courts, match.courtId)} initialMatch={match} role={session.role} teams={snapshot.teams} />
    </main>
  );
}

