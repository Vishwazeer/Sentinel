export const REGIONS = ["MUMBAI", "BANGALORE", "FRANKFURT", "VIRGINIA"] as const;
export type RegionCode = (typeof REGIONS)[number];

export const KINDS = ["SERVER", "DATABASE", "SAAS"] as const;
export type WorkloadKind = (typeof KINDS)[number];

export const STATUSES = ["SUCCEEDED", "WARNING", "FAILED", "RUNNING"] as const;
export type JobStatus = (typeof STATUSES)[number];

export const TIERS = ["PLATINUM", "GOLD", "SILVER", "BRONZE"] as const;
export type SlaTier = (typeof TIERS)[number];

export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const ANOMALY_KINDS = ["ENCRYPTION_SPIKE", "MASS_DELETION", "UNUSUAL_ACCESS", "BACKUP_GAP", "ENTROPY_CHANGE"] as const;
export type AnomalyKind = (typeof ANOMALY_KINDS)[number];

export const ANOMALY_STATUSES = ["OPEN", "INVESTIGATING", "RESOLVED"] as const;
export type AnomalyStatus = (typeof ANOMALY_STATUSES)[number];

/** Dataset reference clock. Everything is generated relative to this instant so SSR, CSR and tests agree. */
export const DATA_NOW = Date.UTC(2026, 10, 26, 6, 0, 0);
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const WINDOW_DAYS = 30;
export const JOB_COUNT = 100_000;
export const WORKLOAD_COUNT = 500;

export const REGION_META: Record<RegionCode, { name: string; code: string; short: string }> = {
  MUMBAI: { name: "Mumbai", code: "IN-WEST-1", short: "mum" },
  BANGALORE: { name: "Bangalore", code: "IN-SOUTH-1", short: "blr" },
  FRANKFURT: { name: "Frankfurt", code: "EU-CENTRAL-1", short: "fra" },
  VIRGINIA: { name: "Virginia", code: "US-EAST-1", short: "vir" },
};

export const KIND_LABEL: Record<WorkloadKind, string> = { SERVER: "Server", DATABASE: "Database", SAAS: "SaaS app" };
export const STATUS_LABEL: Record<JobStatus, string> = { SUCCEEDED: "Succeeded", WARNING: "Warning", FAILED: "Failed", RUNNING: "Running" };
export const TIER_LABEL: Record<SlaTier, string> = { PLATINUM: "Platinum", GOLD: "Gold", SILVER: "Silver", BRONZE: "Bronze" };
export const SEVERITY_LABEL: Record<Severity, string> = { CRITICAL: "Critical", HIGH: "High", MEDIUM: "Medium", LOW: "Low" };
export const ANOMALY_KIND_LABEL: Record<AnomalyKind, string> = {
  ENCRYPTION_SPIKE: "Encryption spike",
  MASS_DELETION: "Mass deletion",
  UNUSUAL_ACCESS: "Unusual access",
  BACKUP_GAP: "Backup gap",
  ENTROPY_CHANGE: "Entropy change",
};
export const ANOMALY_STATUS_LABEL: Record<AnomalyStatus, string> = { OPEN: "Open", INVESTIGATING: "Investigating", RESOLVED: "Resolved" };

export interface SlaPolicySeed {
  id: string;
  tier: SlaTier;
  name: string;
  rpoHours: number;
  retentionDays: number;
  frequency: string;
  immutableCopies: number;
}

export const SLA_POLICIES: Record<SlaTier, SlaPolicySeed> = {
  PLATINUM: { id: "sla-platinum", tier: "PLATINUM", name: "Platinum — tier-0 systems", rpoHours: 4, retentionDays: 90, frequency: "Every 2 hours", immutableCopies: 2 },
  GOLD: { id: "sla-gold", tier: "GOLD", name: "Gold — business critical", rpoHours: 12, retentionDays: 60, frequency: "Every 4 hours", immutableCopies: 1 },
  SILVER: { id: "sla-silver", tier: "SILVER", name: "Silver — standard", rpoHours: 24, retentionDays: 30, frequency: "Every 8 hours", immutableCopies: 1 },
  BRONZE: { id: "sla-bronze", tier: "BRONZE", name: "Bronze — archive", rpoHours: 48, retentionDays: 14, frequency: "Daily", immutableCopies: 0 },
};
