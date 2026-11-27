import { createSchema } from "graphql-yoga";
import { ApiError } from "./errors";
import { DATA_NOW, HOUR, SLA_POLICIES, type AnomalyStatus, type Severity } from "@/lib/data/constants";
import { getDataset, type AnomalySeed, type Job, type WorkloadSeed } from "@/lib/data/dataset";
import { filterJobs } from "@/lib/jobs/filter";
import { validateFilter } from "@/lib/jobs/schema";
import { typeDefs } from "./typeDefs";
import {
  BackupBlockedError,
  aggregates,
  allJobs,
  anomaliesBySeverity,
  decodeCursor,
  encodeCursor,
  getStats,
  jobsForWorkload,
  paginateJobs,
  regionInfo,
  runBackup,
  slaPolicy,
} from "./model";

const iso = (ms: number) => new Date(ms).toISOString();

const DESTRUCTIVE = new Set(["ENCRYPTION_SPIKE", "MASS_DELETION", "ENTROPY_CHANGE"]);

function snapshotsFor(w: WorkloadSeed, limit: number) {
  const anomalies = getDataset().anomalies.filter((a) => a.workloadId === w.id && DESTRUCTIVE.has(a.kind));
  const copies = SLA_POLICIES[w.tier].immutableCopies;
  const out = [];
  let i = 0;
  for (const j of jobsForWorkload(w.id)) {
    if (out.length >= Math.min(limit, 50)) break;
    if (j.status !== "SUCCEEDED" && j.status !== "WARNING") continue;
    const created = j.startedAt + j.durationSec * 1000;
    const tainted = anomalies.some((a) => Math.abs(a.detectedAt - created) < 6 * HOUR);
    out.push({
      id: `snap-${j.id.slice(2)}`,
      workloadId: w.id,
      createdAt: iso(created),
      sizeGb: j.sizeGb,
      immutable: copies > 0 && (copies > 1 || i % 2 === 0),
      status: tainted ? "QUARANTINED" : DATA_NOW - created < 2 * HOUR ? "PENDING" : "VERIFIED",
    });
    i++;
  }
  return out;
}

const resolvers = {
  Query: {
    overview: () => ({}),
    regions: () => (["MUMBAI", "BANGALORE", "FRANKFURT", "VIRGINIA"] as const).map(regionInfo),
    slaPolicies: () => (["PLATINUM", "GOLD", "SILVER", "BRONZE"] as const).map(slaPolicy),
    workload: (_: unknown, { id }: { id: string }) => getDataset().workloadById.get(id) ?? null,
    workloads: (
      _: unknown,
      args: { first?: number; after?: string | null; filter?: { region?: string[]; kind?: string[]; search?: string } | null },
    ) => {
      const f = args.filter ?? {};
      const needle = f.search?.toLowerCase().trim();
      const list = getDataset().workloads.filter(
        (w) =>
          (!f.region?.length || f.region.includes(w.region)) &&
          (!f.kind?.length || f.kind.includes(w.kind)) &&
          (!needle || w.name.toLowerCase().includes(needle) || w.id === needle),
      );
      const start = (decodeCursor("wl", args.after) ?? -1) + 1;
      const size = Math.max(0, Math.min(args.first ?? 25, 100));
      const page = list.slice(start, start + size);
      return {
        edges: page.map((node, i) => ({ cursor: encodeCursor("wl", start + i), node })),
        pageInfo: { endCursor: page.length ? encodeCursor("wl", start + page.length - 1) : null, hasNextPage: start + size < list.length },
        totalCount: list.length,
      };
    },
    backupJobs: (_: unknown, args: { first?: number; after?: string | null; filter?: Record<string, unknown> | null }) => {
      const cleaned = Object.fromEntries(Object.entries(args.filter ?? {}).filter(([, v]) => v !== null && v !== undefined));
      const checked = validateFilter(cleaned);
      if (!checked.ok) throw new ApiError(`Invalid filter: ${checked.issues.join("; ")}`, "BAD_USER_INPUT");
      return paginateJobs(filterJobs(allJobs(), checked.filter), args.first ?? 50, args.after);
    },
    anomalies: (_: unknown, args: { status?: AnomalyStatus[] | null; severity?: Severity[] | null }) =>
      getDataset().anomalies.filter(
        (a) => (!args.status?.length || args.status.includes(a.status)) && (!args.severity?.length || args.severity.includes(a.severity)),
      ),
  },
  Mutation: {
    runBackupNow: async (_: unknown, { workloadId }: { workloadId: string }) => {
      // A short, honest delay so the optimistic UI is visible.
      await new Promise((r) => setTimeout(r, 650));
      try {
        return runBackup(workloadId);
      } catch (err) {
        const code = err instanceof BackupBlockedError ? "BACKUP_BLOCKED" : "NOT_FOUND";
        throw new ApiError((err as Error).message, code);
      }
    },
  },
  Overview: {
    generatedAt: () => iso(DATA_NOW),
    jobCount: () => getDataset().jobs.length,
    successRate: () => aggregates().successRate,
    successRatePrev: () => aggregates().successRatePrev,
    protectedTb: () => aggregates().protectedTb,
    workloadCount: () => getDataset().workloads.length,
    openAnomalies: () => getDataset().anomalies.filter((a) => a.status !== "RESOLVED").length,
    anomaliesBySeverity: () => anomaliesBySeverity(),
    trend: () => aggregates().trend,
    atRisk: (_: unknown, { limit }: { limit?: number }) =>
      [...getDataset().workloads].sort((a, b) => getStats(b.id).riskScore - getStats(a.id).riskScore).slice(0, Math.min(limit ?? 5, 25)),
  },
  Workload: {
    region: (w: WorkloadSeed) => regionInfo(w.region),
    sla: (w: WorkloadSeed) => slaPolicy(w.tier),
    lastBackupAt: (w: WorkloadSeed) => {
      const j = getStats(w.id).lastJob;
      return j ? iso(j.startedAt) : null;
    },
    lastBackupStatus: (w: WorkloadSeed) => getStats(w.id).lastJob?.status ?? "FAILED",
    lastSuccessAt: (w: WorkloadSeed) => {
      const t = getStats(w.id).lastSuccessAt;
      return t ? iso(t) : null;
    },
    slaCompliant: (w: WorkloadSeed) => getStats(w.id).slaCompliant,
    riskScore: (w: WorkloadSeed) => getStats(w.id).riskScore,
    failureRate7d: (w: WorkloadSeed) => getStats(w.id).failureRate7d,
    snapshots: (w: WorkloadSeed, { limit }: { limit?: number }) => snapshotsFor(w, limit ?? 14),
    anomalies: (w: WorkloadSeed) => getDataset().anomalies.filter((a) => a.workloadId === w.id),
    recentJobs: (w: WorkloadSeed, { first, after }: { first?: number; after?: string | null }) =>
      paginateJobs(jobsForWorkload(w.id), first ?? 8, after),
  },
  BackupJob: {
    startedAt: (j: Job) => iso(j.startedAt),
  },
  Anomaly: {
    detectedAt: (a: AnomalySeed) => iso(a.detectedAt),
    workload: (a: AnomalySeed) => getDataset().workloadById.get(a.workloadId)!,
  },
};

export const schema = createSchema({ typeDefs, resolvers });
