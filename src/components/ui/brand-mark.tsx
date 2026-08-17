import styles from "./brand-mark.module.css";

export function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={styles.mark} data-inverse={inverse || undefined} aria-label="MOVIFEST 2K26">
      <span className={styles.mf}>MF</span>
      <span className={styles.slashes} aria-hidden="true">{"//"}</span>
      <span className={styles.year}>26</span>
    </span>
  );
}
