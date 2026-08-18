import Link from "next/link";
import { logoutAction } from "@/app/admin/actions";
import type { StaffSession } from "@/lib/auth/staff";
import styles from "@/app/admin/admin.module.css";

export function AdminBar({ session }: { session: StaffSession }) {
  return (
    <header className={styles.adminBar}>
      <Link href="/admin"><strong>MOVI / CONTROL</strong><span>event operations</span></Link>
      <nav aria-label="Navigazione operativa">
        <Link href="/admin">Overview</Link>
        <Link href="/admin/matches">Matches</Link>
        <Link href="/admin/contests/3pt">3PT</Link>
        {session.role === "director" ? <Link href="/admin/predictions">Predictions</Link> : null}
      </nav>
      <div className={styles.operatorIdentity}><span>{session.role === "director" ? "Director" : "Operator"}</span><small>{session.email}</small></div>
      <form action={logoutAction}><button type="submit">Esci</button></form>
    </header>
  );
}
