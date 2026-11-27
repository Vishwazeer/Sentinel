import type { ReactNode } from "react";
import type { AnomalyStatus, JobStatus, Severity } from "@/lib/data/constants";
import { ANOMALY_STATUS_LABEL, SEVERITY_LABEL, STATUS_LABEL } from "@/lib/data/constants";
import styles from "./Badge.module.css";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

export function Badge({ tone = "neutral", dot = false, children, title }: { tone?: Tone; dot?: boolean; children: ReactNode; title?: string }) {
  return (
    <span className={`${styles.badge} ${styles[tone]}`} title={title}>
      {dot ? <span className={styles.dot} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<JobStatus, Tone> = { SUCCEEDED: "success", WARNING: "warning", FAILED: "danger", RUNNING: "info" };
export function StatusBadge({ status }: { status: JobStatus }) {
  return (
    <span className={`${styles.status} ${styles[STATUS_TONE[status]]}`} data-status={status}>
      <span className={`${styles.dot} ${status === "RUNNING" ? styles.pulse : ""}`} aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}

const SEVERITY_TONE: Record<Severity, Tone> = { CRITICAL: "danger", HIGH: "warning", MEDIUM: "info", LOW: "neutral" };
export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <Badge tone={SEVERITY_TONE[severity]} dot>
      {SEVERITY_LABEL[severity]}
    </Badge>
  );
}

const ANOMALY_STATUS_TONE: Record<AnomalyStatus, Tone> = { OPEN: "danger", INVESTIGATING: "warning", RESOLVED: "neutral" };
export function AnomalyStatusBadge({ status }: { status: AnomalyStatus }) {
  return <Badge tone={ANOMALY_STATUS_TONE[status]}>{ANOMALY_STATUS_LABEL[status]}</Badge>;
}

export { SEVERITY_TONE, STATUS_TONE };
