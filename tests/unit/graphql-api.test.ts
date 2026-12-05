// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createSentinelYoga } from "@/lib/graphql/yoga";
import { getDataset } from "@/lib/data/dataset";
import { JOB_COUNT, WORKLOAD_COUNT } from "@/lib/data/constants";

// Goes through the same Yoga server the Next route uses (HTTP in, JSON out).
const yoga = createSentinelYoga();

const run = async (source: string, variables?: Record<string, unknown>) => {
  const res = await yoga.fetch("http://localhost/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: source, variables }),
  });
  return (await res.json()) as { data?: Record<string, any>; errors?: readonly { message: string; extensions?: Record<string, unknown> }[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
};

describe("seeded dataset", () => {
  it("is deterministic and the advertised size", () => {
    const ds = getDataset();
    expect(ds.workloads).toHaveLength(WORKLOAD_COUNT);
    expect(ds.jobs).toHaveLength(JOB_COUNT);
    expect(ds.jobs[0]!.id).toBe("J-100000");
    expect(ds.workloads[0]!.id).toBe("wl-0001");
    // newest first
    expect(ds.jobs[0]!.startedAt).toBeGreaterThanOrEqual(ds.jobs[1]!.startedAt);
  });
});

describe("GraphQL API", () => {
  it("serves the overview", async () => {
    const { data, errors } = await run("{ overview { jobCount successRate trend { date } atRisk(limit: 5) { id riskScore } } }");
    expect(errors).toBeUndefined();
    expect(data!.overview.jobCount).toBe(JOB_COUNT);
    expect(data!.overview.trend).toHaveLength(30);
    expect(data!.overview.atRisk).toHaveLength(5);
    const scores = data!.overview.atRisk.map((w: { riskScore: number }) => w.riskScore);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it("paginates backup jobs with stable cursors", async () => {
    const q = "query($after: String) { backupJobs(first: 3, after: $after, filter: { status: [FAILED], region: [MUMBAI], sinceDays: 7 }) { totalCount pageInfo { endCursor hasNextPage } edges { node { id status region } } } }";
    const first = await run(q);
    const page1 = first.data!.backupJobs;
    expect(page1.edges).toHaveLength(3);
    expect(page1.totalCount).toBeGreaterThan(3);
    for (const e of page1.edges) expect(e.node).toMatchObject({ status: "FAILED", region: "MUMBAI" });
    const second = await run(q, { after: page1.pageInfo.endCursor });
    const ids1 = page1.edges.map((e: { node: { id: string } }) => e.node.id);
    const ids2 = second.data!.backupJobs.edges.map((e: { node: { id: string } }) => e.node.id);
    expect(ids2.some((id: string) => ids1.includes(id))).toBe(false);
  });

  it("rejects an invalid filter with BAD_USER_INPUT", async () => {
    const { errors } = await run("{ backupJobs(filter: { sinceDays: 99 }) { totalCount } }");
    expect(errors?.[0]?.extensions?.code).toBe("BAD_USER_INPUT");
  });

  it("runs a backup and blocks it while a critical anomaly is open", async () => {
    const ds = getDataset();
    const critical = ds.anomalies.find((a) => a.severity === "CRITICAL" && a.status !== "RESOLVED");
    const blockedIds = new Set(ds.anomalies.filter((a) => a.severity === "CRITICAL" && a.status !== "RESOLVED").map((a) => a.workloadId));
    const healthy = ds.workloads.find((w) => !blockedIds.has(w.id))!;

    const m = "mutation($id: ID!) { runBackupNow(workloadId: $id) { job { id status } workload { id lastBackupStatus } } }";
    const ok = await run(m, { id: healthy.id });
    expect(ok.errors).toBeUndefined();
    expect(ok.data!.runBackupNow.job.status).toBe("RUNNING");
    expect(ok.data!.runBackupNow.workload.lastBackupStatus).toBe("RUNNING");

    if (critical) {
      const blocked = await run(m, { id: critical.workloadId });
      expect(blocked.errors?.[0]?.extensions?.code).toBe("BACKUP_BLOCKED");
    }
  });
});

describe("query depth limit", () => {
  it("rejects cyclic queries nested past the limit", async () => {
    const deep = "{ workload(id: \"wl-0001\") { anomalies { workload { anomalies { workload { anomalies { workload { anomalies { workload { id } } } } } } } } } }";
    const { data, errors } = await run(deep);
    expect(data).toBeUndefined();
    expect(errors?.[0]?.message).toMatch(/limit is 8/);
    expect(errors?.[0]?.extensions?.code).toBe("BAD_USER_INPUT");
  });

  it("still serves normal nested queries", async () => {
    const { errors } = await run("{ workload(id: \"wl-0001\") { id anomalies { id workload { id recentJobs { edges { node { id } } } } } } }");
    expect(errors).toBeUndefined();
  });
});
