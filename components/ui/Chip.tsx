import type { ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./Chip.module.css";

/** A removable filter token. The remove button carries an explicit label for screen readers. */
export function Chip({ label, value, onRemove, tone = "default" }: { label: string; value: ReactNode; onRemove?: () => void; tone?: "default" | "accent" }) {
  return (
    <span className={`${styles.chip} ${tone === "accent" ? styles.accent : ""}`}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value}</span>
      {onRemove ? (
        <button type="button" className={styles.remove} onClick={onRemove} aria-label={`Remove ${label} filter`}>
          <Icon name="close" size={12} />
        </button>
      ) : null}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className={styles.kbd}>{children}</kbd>;
}
