import { AdminBar } from "@/components/admin/admin-bar";
import { ShootingAdminConsole } from "@/components/admin/shooting-admin-console";
import { requireStaffPage } from "@/lib/auth/staff";
import { getShootingAdminDashboard } from "@/lib/data/shooting-admin-data";
import styles from "@/app/admin/admin.module.css";

export default async function ShootingAdminPage() {
  const session = await requireStaffPage();
  const dashboard = await getShootingAdminDashboard(session);
  return (
    <main className={styles.adminPage} id="main-content">
      <AdminBar session={session} />
      <ShootingAdminConsole dashboard={dashboard} />
    </main>
  );
}

