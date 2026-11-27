"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import styles from "./State.module.css";

export function EmptyState({ icon = "search", title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={styles.state}>
      <span className={styles.icon}>
        <Icon name={icon} size={18} />
      </span>
      <p className={styles.title}>{title}</p>
      {children ? <p className={styles.body}>{children}</p> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}

export function ErrorState({ title = "This panel could not load", message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <div className={`${styles.state} ${styles.error}`} role="alert">
      <span className={styles.icon}>
        <Icon name="alert" size={18} />
      </span>
      <p className={styles.title}>{title}</p>
      {message ? <p className={`${styles.body} mono`}>{message}</p> : null}
      {onRetry ? (
        <div className={styles.action}>
          <Button size="sm" icon="refresh" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : null}
    </div>
  );
}

interface BoundaryProps {
  children: ReactNode;
  /** Shown in the fallback, e.g. "Trend chart". */
  label: string;
  onReset?: () => void;
}

/** Contains render errors to one panel so the rest of the console keeps working. */
export class ErrorBoundary extends Component<BoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (process.env.NODE_ENV !== "production") console.error(`[${this.props.label}]`, error, info.componentStack);
  }

  reset = () => {
    this.props.onReset?.();
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return <ErrorState title={`${this.props.label} crashed`} message={this.state.error.message} onRetry={this.reset} />;
    }
    return this.props.children;
  }
}
