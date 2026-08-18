import { redirect } from "next/navigation";
import { AdminBar } from "@/components/admin/admin-bar";
import { PredictionAdminConsole } from "@/components/admin/prediction-admin-console";
import { requireStaffPage } from "@/lib/auth/staff";
import { getPredictionAdminDashboard } from "@/lib/data/prediction-admin-data";
import styles from "@/app/admin/admin.module.css";

export default async function PredictionAdminPage({ searchParams }: { searchParams: Promise<{ player?: string }> }) {
  const session = await requireStaffPage();
  if (session.role !== "director") redirect("/admin?notice=director-required");
  const { player } = await searchParams;
  const inspectedPlayerId = typeof player === "string" && /^[0-9a-f-]{36}$/i.test(player) ? player : undefined;
  const dashboard = await getPredictionAdminDashboard(session, inspectedPlayerId);
  return <main className={styles.adminPage} id="main-content"><AdminBar session={session} /><PredictionAdminConsole dashboard={dashboard} /></main>;
}
