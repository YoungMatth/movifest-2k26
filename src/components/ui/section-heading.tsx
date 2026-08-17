import styles from "./section-heading.module.css";

interface SectionHeadingProps {
  index: string;
  kicker: string;
  title: string;
  action?: React.ReactNode;
  inverse?: boolean;
}

export function SectionHeading({ index, kicker, title, action, inverse = false }: SectionHeadingProps) {
  return (
    <div className={styles.heading} data-inverse={inverse || undefined}>
      <div className={styles.meta}>
        <span>{index}</span>
        <span>{kicker}</span>
      </div>
      <h2>{title}</h2>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}

