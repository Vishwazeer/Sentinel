import type { HTMLAttributes, ReactNode } from "react";
import styles from "./Card.module.css";

export function Card({ className, interactive, children, ...rest }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div className={[styles.card, interactive ? styles.interactive : "", className ?? ""].join(" ")} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, actions, id }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <div className={styles.header}>
      <div className={styles.titles}>
        <h2 id={id}>{title}</h2>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
