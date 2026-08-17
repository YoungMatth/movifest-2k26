import { BrandMark } from "@/components/ui/brand-mark";
import { ArrowUpRightIcon } from "@/components/ui/icons";
import styles from "./site-footer.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.top}>
        <BrandMark inverse />
        <p>Il playground non aspetta.</p>
        <a href="#top">Torna su <ArrowUpRightIcon /></a>
      </div>
      <div className={styles.wordmark} aria-hidden="true">MOVIFEST</div>
      <div className={styles.meta}>
        <span>3V3 OPEN · 03.09.26</span>
        <span>Demo data · M0 prototype</span>
        <span>© 2026 MOVIFEST</span>
      </div>
    </footer>
  );
}

