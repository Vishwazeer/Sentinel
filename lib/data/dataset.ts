import {
  ANOMALY_KINDS,
  DATA_NOW,
  DAY,
  HOUR,
  JOB_COUNT,
  REGION_META,
  SLA_POLICIES,
  WINDOW_DAYS,
  WORKLOAD_COUNT,
  type AnomalyKind,
  type AnomalyStatus,
  type JobStatus,
  type RegionCode,
  type Severity,
  type SlaTier,
  type WorkloadKind,
} from "./constants";
import { hashString, mulberry32, pick, weighted } from "./prng";

export interface WorkloadSeed {
  id: string;
  name: string;
  kind: WorkloadKind;
  region: RegionCode;
  tier: SlaTier;
  sizeGb: number;
  owner: string;
  /** Extra failure probability for this workload, 0..0.3. */
  flakiness: number;
}

export interface Job {
  /** Monotonic sequence: higher is newer. Used as the stable pagination key. */
  seq: number;
  id: string;
  workloadId: string;
  workloadName: string;
  kind: WorkloadKind;
  region: RegionCode;
  tier: SlaTier;
  status: JobStatus;
  startedAt: number;
  durationSec: number;
  sizeGb: number;
}

export interface AnomalySeed {
  id: string;
  workloadId: string;
  severity: Severity;
  kind: AnomalyKind;
  status: AnomalyStatus;
  detectedAt: number;
  filesAffected: number;
  summary: string;
}

/** Window in which Mumbai workloads suffered a storage-array incident. It makes the 30-day trend tell a story. */
export const MUMBAI_INCIDENT = { from: DATA_NOW - 6 * DAY, to: DATA_NOW - 3.5 * DAY };

const OWNERS = ["Payments", "Identity", "Data Platform", "Finance Ops", "Customer Care", "Risk", "Growth", "Core Banking", "HR Systems", "Internal Tools", "Logistics", "Legal"];
const SERVER_ROLES = ["app", "web", "api", "batch", "files", "dir", "build", "queue"];
const DB_ROLES = ["pg", "sql", "kv", "ts", "olap", "ledger"];
const SAAS_SUITES = ["Mail tenant", "Docs drive", "CRM workspace", "Chat workspace", "Ticketing", "Wiki space"];
const SAAS_DEPTS = ["Finance", "Legal", "Sales", "Engineering", "People", "Support", "Operations", "Marketing", "Security", "Procurement"];
const ENVS = ["prod", "prod", "prod", "stg", "dr"];

export function generateWorkloads(): WorkloadSeed[] {
  const rand = mulberry32(0x5e471e1);
  const used = new Set<string>();
  const out: WorkloadSeed[] = [];
  for (let i = 0; i < WORKLOAD_COUNT; i++) {
    const region = weighted<RegionCode>(rand, [["MUMBAI", 0.3], ["BANGALORE", 0.25], ["FRANKFURT", 0.25], ["VIRGINIA", 0.2]]);
    const kind = weighted<WorkloadKind>(rand, [["SERVER", 0.45], ["DATABASE", 0.3], ["SAAS", 0.25]]);
    const tier = weighted<SlaTier>(rand, [["PLATINUM", 0.12], ["GOLD", 0.3], ["SILVER", 0.38], ["BRONZE", 0.2]]);
    const short = REGION_META[region].short;
    const num = String(Math.floor(rand() * 900) + 100);
    let name: string;
    let sizeGb: number;
    if (kind === "SERVER") {
      name = `${pick(rand, ENVS)}-${pick(rand, SERVER_ROLES)}-${short}-${num}`;
      sizeGb = 40 + rand() * 1800;
    } else if (kind === "DATABASE") {
      name = `${pick(rand, ENVS)}-${pick(rand, DB_ROLES)}-${short}-${num}`;
      sizeGb = 120 + rand() * rand() * 7800;
    } else {
      name = `${pick(rand, SAAS_SUITES)} / ${pick(rand, SAAS_DEPTS)} ${short.toUpperCase()}`;
      sizeGb = 20 + rand() * 1400;
    }
    let unique = name;
    let n = 2;
    while (used.has(unique)) unique = `${name}-${n++}`;
    used.add(unique);
    const flaky = rand() < 0.07;
    out.push({
      id: `wl-${String(i + 1).padStart(4, "0")}`,
      name: unique,
      kind,
      region,
      tier,
      sizeGb: Math.round(sizeGb * 10) / 10,
      owner: pick(rand, OWNERS),
      flakiness: flaky ? 0.08 + rand() * 0.22 : rand() * 0.015,
    });
  }
  return out;
}

const TIER_WEIGHT: Record<SlaTier, number> = { PLATINUM: 6, GOLD: 3, SILVER: 1.6, BRONZE: 1 };

/**
 * 100,000 backup jobs over 30 days, sorted newest first.
 * Deterministic: generated identically in the browser (jobs table) and on the server (GraphQL).
 */
export function generateJobs(workloads: WorkloadSeed[]): Job[] {
  const rand = mulberry32(0x0b4c0b5);
  const cumulative = new Float64Array(workloads.length);
  let total = 0;
  workloads.forEach((w, i) => {
    total += TIER_WEIGHT[w.tier];
    cumulative[i] = total;
  });
  const pickWorkload = (): WorkloadSeed => {
    const r = rand() * total;
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cumulative[mid]! < r) lo = mid + 1;
      else hi = mid;
    }
    return workloads[lo]!;
  };

  const jobs: Job[] = new Array(JOB_COUNT);
  for (let i = 0; i < JOB_COUNT; i++) {
    const w = pickWorkload();
    const startedAt = Math.floor(DATA_NOW - rand() * WINDOW_DAYS * DAY);
    const incremental = 0.01 + rand() * 0.07;
    const sizeGb = Math.max(0.1, Math.round(w.sizeGb * incremental * 10) / 10);
    const durationSec = Math.round(30 + sizeGb * (4 + rand() * 9));
    const inIncident = w.region === "MUMBAI" && startedAt >= MUMBAI_INCIDENT.from && startedAt <= MUMBAI_INCIDENT.to;
    const pFail = 0.012 + w.flakiness + (inIncident ? 0.24 : 0);
    const r = rand();
    let status: JobStatus = r < pFail ? "FAILED" : r < pFail + 0.025 ? "WARNING" : "SUCCEEDED";
    if (startedAt + durationSec * 1000 > DATA_NOW) status = "RUNNING";
    jobs[i] = {
      seq: 0,
      id: "",
      workloadId: w.id,
      workloadName: w.name,
      kind: w.kind,
      region: w.region,
      tier: w.tier,
      status,
      startedAt,
      durationSec,
      sizeGb,
    };
  }
  jobs.sort((a, b) => b.startedAt - a.startedAt);
  for (let i = 0; i < JOB_COUNT; i++) {
    const seq = JOB_COUNT - i;
    const job = jobs[i]!;
    job.seq = seq;
    job.id = `J-${String(seq).padStart(6, "0")}`;
  }
  return jobs;
}

const SUMMARY: Record<AnomalyKind, (n: number, rand: () => number) => string> = {
  ENCRYPTION_SPIKE: (n) => `${n.toLocaleString("en-US")} files rewritten with high-entropy content between two snapshots.`,
  MASS_DELETION: (n) => `${n.toLocaleString("en-US")} files deleted in under 20 minutes, 14x the 30-day baseline.`,
  UNUSUAL_ACCESS: (_n, rand) => `Backup credentials used from a host outside the allow-list (${Math.floor(rand() * 200) + 10} requests).`,
  BACKUP_GAP: (_n, rand) => `No successful backup for ${Math.floor(rand() * 30) + 18} hours; policy expects one every few hours.`,
  ENTROPY_CHANGE: (n) => `File-type entropy drifted on ${n.toLocaleString("en-US")} files; extensions unchanged.`,
};

const KIND_SEVERITY: Record<AnomalyKind, readonly (readonly [Severity, number])[]> = {
  ENCRYPTION_SPIKE: [["CRITICAL", 0.6], ["HIGH", 0.4]],
  MASS_DELETION: [["CRITICAL", 0.3], ["HIGH", 0.5], ["MEDIUM", 0.2]],
  UNUSUAL_ACCESS: [["HIGH", 0.4], ["MEDIUM", 0.4], ["LOW", 0.2]],
  BACKUP_GAP: [["MEDIUM", 0.5], ["LOW", 0.5]],
  ENTROPY_CHANGE: [["HIGH", 0.2], ["MEDIUM", 0.4], ["LOW", 0.4]],
};

export function generateAnomalies(workloads: WorkloadSeed[]): AnomalySeed[] {
  const rand = mulberry32(0xa40a1e5);
  const out: AnomalySeed[] = [];
  const add = (w: WorkloadSeed, kind: AnomalyKind, detectedAt: number, severity?: Severity) => {
    const sev = severity ?? weighted(rand, KIND_SEVERITY[kind]);
    const ageDays = (DATA_NOW - detectedAt) / DAY;
    const status: AnomalyStatus =
      ageDays < 2.5 ? (rand() < 0.75 ? "OPEN" : "INVESTIGATING") : ageDays < 8 ? weighted(rand, [["OPEN", 0.25], ["INVESTIGATING", 0.35], ["RESOLVED", 0.4]]) : "RESOLVED";
    const files = Math.floor(200 + rand() * rand() * 48_000);
    out.push({
      id: "",
      workloadId: w.id,
      severity: sev,
      kind,
      status,
      detectedAt,
      filesAffected: kind === "BACKUP_GAP" || kind === "UNUSUAL_ACCESS" ? 0 : files,
      summary: SUMMARY[kind](files, rand),
    });
  };

  // The Mumbai incident: a cluster of encryption spikes on Mumbai workloads.
  const mumbai = workloads.filter((w) => w.region === "MUMBAI" && w.kind !== "SAAS");
  for (let i = 0; i < 6; i++) {
    const w = mumbai[Math.floor(rand() * mumbai.length)]!;
    add(w, "ENCRYPTION_SPIKE", MUMBAI_INCIDENT.from + rand() * (MUMBAI_INCIDENT.to - MUMBAI_INCIDENT.from), i < 3 ? "CRITICAL" : "HIGH");
  }
  // Flaky workloads raise backup gaps; the rest of the fleet gets background noise.
  for (const w of workloads) {
    if (w.flakiness > 0.05 && rand() < 0.7) add(w, "BACKUP_GAP", DATA_NOW - rand() * 10 * DAY);
    if (rand() < 0.11) add(w, pick(rand, ANOMALY_KINDS), DATA_NOW - Math.pow(rand(), 1.6) * WINDOW_DAYS * DAY);
  }
  out.sort((a, b) => b.detectedAt - a.detectedAt);
  out.forEach((a, i) => (a.id = `AN-${String(out.length - i).padStart(4, "0")}`));
  return out;
}

export interface Dataset {
  workloads: WorkloadSeed[];
  workloadById: Map<string, WorkloadSeed>;
  jobs: Job[];
  /** Job indices per workload, newest first. */
  jobsByWorkload: Map<string, number[]>;
  anomalies: AnomalySeed[];
}

let cached: Dataset | null = null;

export function getDataset(): Dataset {
  if (cached) return cached;
  const workloads = generateWorkloads();
  const jobs = generateJobs(workloads);
  const jobsByWorkload = new Map<string, number[]>();
  for (let i = 0; i < jobs.length; i++) {
    const id = jobs[i]!.workloadId;
    let list = jobsByWorkload.get(id);
    if (!list) jobsByWorkload.set(id, (list = []));
    list.push(i);
  }
  cached = {
    workloads,
    workloadById: new Map(workloads.map((w) => [w.id, w])),
    jobs,
    jobsByWorkload,
    anomalies: generateAnomalies(workloads),
  };
  return cached;
}

/** Workloads only: cheap, used by the command palette without generating 100k jobs. */
let workloadsOnly: WorkloadSeed[] | null = null;
export function getWorkloads(): WorkloadSeed[] {
  if (cached) return cached.workloads;
  return (workloadsOnly ??= generateWorkloads());
}

export function rpoMs(tier: SlaTier): number {
  return SLA_POLICIES[tier].rpoHours * HOUR;
}

export { hashString };
