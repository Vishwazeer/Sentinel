import {
  DATA_NOW,
  DAY,
  REGIONS,
  REGION_META,
  SEVERITIES,
  SLA_POLICIES,
  TIERS,
  WINDOW_DAYS,
  type RegionCode,
  type Severity,
  type SlaTier,
} from "@/lib/data/constants";
import { getDataset, rpoMs, type AnomalySeed, type Job, type WorkloadSeed } from "@/lib/data/dataset";

/**
 * Read model over the seeded dataset plus a tiny in-memory write log for `runBackupNow`.
 * The write log lives per server instance (fine for a demo; a real API would persist it).
 */

export interface WorkloadStats {
  lastJob: Job | null;
  lastSuccessAt: number | null;
  failureRate7d: number;
  slaCompliant: boolean;
  openAnomalies: AnomalySeed[];
  riskScore: number;
}

const manualJobs = new Map<string, Job[]>();
let manualSeq = 0;

const SEVERITY_WEIGHT: Record<Severity, number> = { CRITICAL: 35, HIGH: 20, MEDIUM: 8, LOW: 3 };

let statsCache: Map<string, WorkloadStats> | null = null;

function computeStats(): Map<string, WorkloadStats> {
  const ds = getDataset();
  const openByWorkload = new Map<string, AnomalySeed[]>();
  for (const a of ds.anomalies) {
    if (a.status === "RESOLVED") continue;
    const list = openByWorkload.get(a.workloadId) ?? [];
    list.push(a);
    openByWorkload.set(a.workloadId, list);
  }
  const out = new Map<string, WorkloadStats>();
  const weekAgo = DATA_NOW - 7 * DAY;
  for (const w of ds.workloads) {
    const idx = ds.jobsByWorkload.get(w.id) ?? [];
    let lastSuccessAt: number | null = null;
    let finished7 = 0;
    let failed7 = 0;
    for (const i of idx) {
      const j = ds.jobs[i]!;
      if (lastSuccessAt === null && (j.status === "SUCCEEDED" || j.status === "WARNING")) lastSuccessAt = j.startedAt + j.durationSec * 1000;
      if (j.startedAt < weekAgo) break;
      if (j.status !== "RUNNING") finished7++;
      if (j.status === "FAILED") failed7++;
    }
    const failureRate7d = finished7 ? failed7 / finished7 : 0;
    const slaCompliant = lastSuccessAt !== null && DATA_NOW - lastSuccessAt <= rpoMs(w.tier);
    const open = openByWorkload.get(w.id) ?? [];
    const riskScore = Math.min(
      100,
      Math.round(failureRate7d * 220 + open.reduce((s, a) => s + SEVERITY_WEIGHT[a.severity], 0) + (slaCompliant ? 0 : 22)),
    );
    out.set(w.id, {
      lastJob: idx.length ? ds.jobs[idx[0]!]! : null,
      lastSuccessAt,
      failureRate7d,
      slaCompliant,
      openAnomalies: open,
      riskScore,
    });
  }
  return out;
}

export function getStats(workloadId: string): WorkloadStats {
  statsCache ??= computeStats();
  const base = statsCache.get(workloadId);
  if (!base) throw new Error(`Unknown workload ${workloadId}`);
  const manual = manualJobs.get(workloadId);
  return manual?.length ? { ...base, lastJob: manual[0]! } : base;
}

export function allJobs(): Job[] {
  const ds = getDataset();
  if (manualJobs.size === 0) return ds.jobs;
  const extra = [...manualJobs.values()].flat().sort((a, b) => b.seq - a.seq);
  return [...extra, ...ds.jobs];
}

export function jobsForWorkload(workloadId: string): Job[] {
  const ds = getDataset();
  const idx = ds.jobsByWorkload.get(workloadId) ?? [];
  return [...(manualJobs.get(workloadId) ?? []), ...idx.map((i) => ds.jobs[i]!)];
}

export class BackupBlockedError extends Error {}

export function runBackup(workloadId: string): { job: Job; workload: WorkloadSeed } {
  const ds = getDataset();
  const w = ds.workloadById.get(workloadId);
  if (!w) throw new Error(`No workload with id ${workloadId}.`);
  const stats = getStats(workloadId);
  const critical = stats.openAnomalies.find((a) => a.severity === "CRITICAL");
  if (critical) {
    throw new BackupBlockedError(`Backups for ${w.name} are paused while critical anomaly ${critical.id} is open. Resolve it, then retry.`);
  }
  manualSeq++;
  const seq = 100_000 + manualSeq;
  const job: Job = {
    seq,
    id: `J-${String(seq).padStart(6, "0")}`,
    workloadId: w.id,
    workloadName: w.name,
    kind: w.kind,
    region: w.region,
    tier: w.tier,
    status: "RUNNING",
    startedAt: DATA_NOW + manualSeq * 1000,
    durationSec: Math.round(60 + w.sizeGb * 0.05),
    sizeGb: Math.round(w.sizeGb * 0.03 * 10) / 10,
  };
  manualJobs.set(w.id, [job, ...(manualJobs.get(w.id) ?? [])]);
  return { job, workload: w };
}

// ---------- aggregates ----------

function rate(jobs: Iterable<Job>, from: number, to: number, region?: RegionCode): number {
  let ok = 0;
  let done = 0;
  for (const j of jobs) {
    if (j.startedAt < from || j.startedAt >= to || j.status === "RUNNING") continue;
    if (region && j.region !== region) continue;
    done++;
    if (j.status !== "FAILED") ok++;
  }
  return done ? ok / done : 1;
}

export interface TrendPoint {
  date: string;
  succeeded: number;
  warning: number;
  failed: number;
  successRate: number;
}

let aggCache: {
  trend: TrendPoint[];
  successRate: number;
  successRatePrev: number;
  regions: Map<RegionCode, { workloadCount: number; protectedTb: number; successRate: number; openAnomalies: number }>;
  tiers: Map<SlaTier, { compliance: number; workloadCount: number }>;
  protectedTb: number;
} | null = null;

export function aggregates() {
  if (aggCache) return aggCache;
  const ds = getDataset();
  const start = DATA_NOW - WINDOW_DAYS * DAY;
  const days = Array.from({ length: WINDOW_DAYS }, () => ({ succeeded: 0, warning: 0, failed: 0 }));
  for (const j of ds.jobs) {
    const d = Math.min(WINDOW_DAYS - 1, Math.floor((j.startedAt - start) / DAY));
    const bucket = days[d];
    if (!bucket) continue;
    if (j.status === "SUCCEEDED") bucket.succeeded++;
    else if (j.status === "WARNING") bucket.warning++;
    else if (j.status === "FAILED") bucket.failed++;
  }
  const trend = days.map((b, i) => {
    const total = b.succeeded + b.warning + b.failed;
    return { date: new Date(start + (i + 1) * DAY).toISOString(), ...b, successRate: total ? (b.succeeded + b.warning) / total : 1 };
  });

  const openAnoms = ds.anomalies.filter((a) => a.status !== "RESOLVED");
  const regions = new Map(
    REGIONS.map((r) => {
      const ws = ds.workloads.filter((w) => w.region === r);
      return [
        r,
        {
          workloadCount: ws.length,
          protectedTb: ws.reduce((s, w) => s + w.sizeGb, 0) / 1024,
          successRate: rate(ds.jobs, DATA_NOW - 7 * DAY, DATA_NOW + 1, r),
          openAnomalies: openAnoms.filter((a) => ds.workloadById.get(a.workloadId)?.region === r).length,
        },
      ] as const;
    }),
  );
  const tiers = new Map(
    TIERS.map((t) => {
      const ws = ds.workloads.filter((w) => w.tier === t);
      const compliant = ws.filter((w) => getStats(w.id).slaCompliant).length;
      return [t, { compliance: ws.length ? compliant / ws.length : 1, workloadCount: ws.length }] as const;
    }),
  );
  aggCache = {
    trend,
    successRate: rate(ds.jobs, DATA_NOW - 7 * DAY, DATA_NOW + 1),
    successRatePrev: rate(ds.jobs, DATA_NOW - 14 * DAY, DATA_NOW - 7 * DAY),
    regions,
    tiers,
    protectedTb: ds.workloads.reduce((s, w) => s + w.sizeGb, 0) / 1024,
  };
  return aggCache;
}

export function regionInfo(code: RegionCode) {
  const a = aggregates().regions.get(code)!;
  return { id: code, name: REGION_META[code].name, code: REGION_META[code].code, ...a };
}

export function slaPolicy(tier: SlaTier) {
  const t = aggregates().tiers.get(tier)!;
  return { ...SLA_POLICIES[tier], ...t };
}

export function anomaliesBySeverity(): { severity: Severity; count: number }[] {
  const open = getDataset().anomalies.filter((a) => a.status !== "RESOLVED");
  return SEVERITIES.map((s) => ({ severity: s, count: open.filter((a) => a.severity === s).length }));
}

// ---------- cursors ----------

export function encodeCursor(kind: string, value: number): string {
  return Buffer.from(`${kind}:${value}`).toString("base64url");
}

export function decodeCursor(kind: string, cursor: string | null | undefined): number | null {
  if (!cursor) return null;
  try {
    const [k, v] = Buffer.from(cursor, "base64url").toString("utf8").split(":");
    const n = Number(v);
    return k === kind && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** Keyset pagination over a list sorted by `seq` desc. */
export function paginateJobs(list: Job[], first: number, after: string | null | undefined) {
  const afterSeq = decodeCursor("job", after);
  let start = 0;
  if (afterSeq !== null) {
    start = list.findIndex((j) => j.seq < afterSeq);
    if (start === -1) start = list.length;
  }
  const size = Math.max(0, Math.min(first, 200));
  const page = list.slice(start, start + size);
  return {
    edges: page.map((node) => ({ cursor: encodeCursor("job", node.seq), node })),
    pageInfo: { endCursor: page.length ? encodeCursor("job", page[page.length - 1]!.seq) : null, hasNextPage: start + size < list.length },
    totalCount: list.length,
  };
}
