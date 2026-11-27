"use client";

import { useSearchParams } from "next/navigation";
import { AnomalyStatusBadge, SeverityBadge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { Ring } from "@/components/ui/Ring";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { EmptyState, ErrorBoundary, ErrorState } from "@/components/ui/State";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useWorkloadLink } from "@/components/shell/useWorkloadLink";
import { ANOMALY_KIND_LABEL, DATA_NOW, HOUR, KIND_LABEL, TIER_LABEL } from "@/lib/data/constants";
import { formatDateTime, formatDuration, formatPercent, formatRelative, formatSize } from "@/lib/format";
import {
  WorkloadJobsDocument,
  useRunBackupNowMutation,
  useWorkloadDetailQuery,
  type RunBackupNowMutation,
  type WorkloadDetailQuery,
} from "@/lib/graphql/generated";
import { localJobs } from "@/lib/jobs/localJobs";
import styles from "./WorkloadDrawer.module.css";

type W = NonNullable<WorkloadDetailQuery["workload"]>;

export function WorkloadDrawer() {
  const params = useSearchParams();
  const id = params.get("workload");
  const link = useWorkloadLink();
  const { data, error, refetch } = useWorkloadDetailQuery({ variables: { id: id ?? "" }, skip: !id });
  const w = data?.workload;

  return (
    <Drawer
      open={Boolean(id)}
      onOpenChange={(o) => {
        if (!o) link.close();
      }}
      title={w ? w.name : id ? <Skeleton width={220} height={18} /> : ""}
      description={w ? `${KIND_LABEL[w.kind]} in ${w.region.name}, owned by ${w.owner}` : undefined}
      footer={w ? <RunBackupFooter w={w} /> : undefined}
    >
      {error && !w ? (
        <ErrorState title="Workload details did not load" message={error.message} onRetry={() => void refetch()} />
      ) : data && !w ? (
        <EmptyState icon="search" title={`No workload with id ${id}`}>
          The link may be out of date. Search for the workload from the command palette.
        </EmptyState>
      ) : w ? (
        <ErrorBoundary label="Workload panel" onReset={() => void refetch()}>
          <WorkloadBody w={w} />
        </ErrorBoundary>
      ) : (
        <DrawerSkeleton />
      )}
    </Drawer>
  );
}

function WorkloadBody({ w }: { w: W }) {
  const openAnomalies = w.anomalies.filter((a) => a.status !== "RESOLVED");
  return (
    <>
      <dl className={styles.summary}>
        <div>
          <dt>Last backup</dt>
          <dd>
            <StatusBadge status={w.lastBackupStatus} />
            <span className="mono faint">{w.lastBackupAt ? formatRelative(w.lastBackupAt) : "never"}</span>
          </dd>
        </div>
        <div>
          <dt>SLA</dt>
          <dd>
            {TIER_LABEL[w.sla.tier]}
            <span className={w.slaCompliant ? styles.ok : styles.bad}>{w.slaCompliant ? "Within RPO" : "RPO breached"}</span>
          </dd>
        </div>
        <div>
          <dt>Risk score</dt>
          <dd className="mono">
            {w.riskScore}
            <span className="faint">/100</span>
          </dd>
        </div>
        <div>
          <dt>Protected size</dt>
          <dd className="mono">{formatSize(w.sizeGb)}</dd>
        </div>
      </dl>
      <Tabs
        label="Workload details"
        items={[
          { id: "snapshots", label: "Snapshots", content: <Snapshots w={w} /> },
          { id: "sla", label: "SLA policy", content: <Policy w={w} /> },
          {
            id: "anomalies",
            label: (
              <>
                Anomalies{openAnomalies.length ? <span className={`${styles.tabCount} mono`}>{openAnomalies.length}</span> : null}
              </>
            ),
            content: <Anomalies w={w} />,
          },
          { id: "jobs", label: "Job history", content: <JobHistory w={w} /> },
        ]}
      />
    </>
  );
}

function Snapshots({ w }: { w: W }) {
  if (!w.snapshots.length) return <EmptyState icon="snapshot" title="No restorable snapshots yet">The next successful backup creates one.</EmptyState>;
  const times = w.snapshots.map((s) => Date.parse(s.createdAt));
  const min = Math.min(...times);
  const span = Math.max(HOUR, DATA_NOW - min);
  return (
    <div>
      <div className={styles.strip} aria-hidden="true">
        <span className={styles.stripLine} />
        {w.snapshots.map((s, i) => (
          <span key={s.id} className={`${styles.stripDot} ${styles[s.status.toLowerCase()]}`} style={{ left: `${((times[i]! - min) / span) * 100}%` }} />
        ))}
        <span className={`${styles.stripEdge} mono`}>{formatRelative(min)}</span>
        <span className={`${styles.stripEdge} ${styles.stripNow} mono`}>now</span>
      </div>
      <ol className={styles.timeline}>
        {w.snapshots.map((s) => (
          <li key={s.id} className={styles.snap}>
            <span className={`${styles.node} ${styles[s.status.toLowerCase()]}`} aria-hidden="true" />
            <div className={styles.snapMain}>
              <span className="mono">{formatDateTime(s.createdAt)}</span>
              <span className="faint mono">{formatRelative(s.createdAt)}</span>
            </div>
            <span className={`${styles.snapSize} mono muted`}>{formatSize(s.sizeGb)}</span>
            <span className={styles.snapFlags}>
              {s.immutable ? (
                <span className={styles.immutable} title="Immutable copy: cannot be altered or deleted before retention ends">
                  <Icon name="lock" size={12} /> Immutable
                </span>
              ) : null}
              <span className={`${styles.snapStatus} ${styles[s.status.toLowerCase()]}`}>
                {s.status === "VERIFIED" ? "Verified" : s.status === "PENDING" ? "Verifying" : "Quarantined"}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Policy({ w }: { w: W }) {
  const since = w.lastSuccessAt ? DATA_NOW - Date.parse(w.lastSuccessAt) : null;
  const rpo = w.sla.rpoHours * HOUR;
  return (
    <div className={styles.policy}>
      <div className={styles.policyHead}>
        <Ring value={w.sla.compliance} size={56} stroke={5} label={`${TIER_LABEL[w.sla.tier]} fleet compliance`} />
        <div>
          <p className={styles.policyName}>{w.sla.name}</p>
          <p className="muted">
            <span className="mono">{formatPercent(w.sla.compliance)}</span> of workloads on this policy are within RPO.
          </p>
        </div>
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>Recovery point objective</dt>
          <dd className="mono">{w.sla.rpoHours} h</dd>
        </div>
        <div>
          <dt>Schedule</dt>
          <dd>{w.sla.frequency}</dd>
        </div>
        <div>
          <dt>Retention</dt>
          <dd className="mono">{w.sla.retentionDays} days</dd>
        </div>
        <div>
          <dt>Immutable copies</dt>
          <dd className="mono">{w.sla.immutableCopies}</dd>
        </div>
        <div>
          <dt>Last good backup</dt>
          <dd className="mono">{w.lastSuccessAt ? formatDateTime(w.lastSuccessAt) : "None in 30 days"}</dd>
        </div>
        <div>
          <dt>Headroom</dt>
          <dd className={`mono ${since !== null && since <= rpo ? styles.ok : styles.bad}`}>
            {since === null ? "Breached" : since <= rpo ? `${formatDuration(Math.round((rpo - since) / 1000))} left` : `${formatDuration(Math.round((since - rpo) / 1000))} over`}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function Anomalies({ w }: { w: W }) {
  if (!w.anomalies.length) return <EmptyState icon="shield" title="No anomalies on this workload">Sentinel scans every snapshot for encryption, deletion and access patterns.</EmptyState>;
  return (
    <ul className={styles.anoms}>
      {w.anomalies.map((a) => (
        <li key={a.id} className={styles.anom}>
          <div className={styles.anomHead}>
            <SeverityBadge severity={a.severity} />
            <span className={styles.anomKind}>{ANOMALY_KIND_LABEL[a.kind]}</span>
            <span className="mono faint">{a.id}</span>
            <span className={styles.anomStatus}>
              <AnomalyStatusBadge status={a.status} />
            </span>
          </div>
          <p className={styles.anomText}>{a.summary}</p>
          <p className="mono faint">
            Detected {formatDateTime(a.detectedAt)} UTC, {formatRelative(a.detectedAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function JobHistory({ w }: { w: W }) {
  const { fetchMore, loading } = useWorkloadDetailQuery({ variables: { id: w.id }, fetchPolicy: "cache-only" });
  const conn = w.recentJobs;
  return (
    <div>
      <p className={`${styles.historyMeta} muted`}>
        Showing <span className="mono">{conn.edges.length}</span> of <span className="mono">{conn.totalCount}</span> jobs, newest first.
      </p>
      <ul className={styles.jobs} data-testid="workload-jobs">
        {conn.edges.map(({ node: j }) => (
          <li key={j.id} className={styles.job}>
            <span className="mono faint">{j.id.startsWith("optimistic") ? "queued" : j.id}</span>
            <StatusBadge status={j.status} />
            <span className="mono">{formatDateTime(j.startedAt)}</span>
            <span className="mono muted">{j.durationSec ? formatDuration(j.durationSec) : "–"}</span>
          </li>
        ))}
      </ul>
      {conn.pageInfo.hasNextPage ? (
        <Button
          size="sm"
          loading={loading}
          onClick={() => void fetchMore({ query: WorkloadJobsDocument, variables: { id: w.id, after: conn.pageInfo.endCursor } })}
        >
          Load 8 more
        </Button>
      ) : null}
    </div>
  );
}

function RunBackupFooter({ w }: { w: W }) {
  const { toast } = useToast();
  const [run, { loading }] = useRunBackupNowMutation();
  const running = w.lastBackupStatus === "RUNNING";

  const onRun = () => {
    const startedAt = new Date(DATA_NOW).toISOString();
    void run({
      variables: { workloadId: w.id },
      // Cast: generated operation types omit __typename, but Apollo needs it to normalise the optimistic write.
      optimisticResponse: {
        runBackupNow: {
          __typename: "RunBackupPayload",
          job: {
            __typename: "BackupJob",
            id: `optimistic-${w.id}`,
            workloadId: w.id,
            workloadName: w.name,
            kind: w.kind,
            region: w.region.id,
            tier: w.sla.tier,
            status: "RUNNING",
            startedAt,
            durationSec: 0,
            sizeGb: 0,
          },
          workload: { __typename: "Workload", id: w.id, lastBackupAt: startedAt, lastBackupStatus: "RUNNING" },
        },
      } as unknown as RunBackupNowMutation,
      update(cache, { data }) {
        const job = data?.runBackupNow.job;
        if (!job) return;
        cache.modify({
          id: cache.identify({ __typename: "Workload", id: w.id }),
          fields: {
            recentJobs(existing, { toReference }) {
              const conn = (existing ?? {}) as { edges?: unknown[]; totalCount?: number };
              const ref = toReference({ __typename: "BackupJob", id: job.id });
              return {
                ...conn,
                edges: [{ __typename: "BackupJobEdge", cursor: "", node: ref }, ...(conn.edges ?? [])],
                totalCount: (conn.totalCount ?? 0) + 1,
              } as typeof existing;
            },
          },
        });
      },
      onCompleted(data) {
        const j = data.runBackupNow.job;
        localJobs.add({ ...j, seq: Number(j.id.slice(2)), startedAt: Date.parse(j.startedAt) });
        toast({ tone: "success", title: `Backup started for ${w.name}`, description: `Job ${j.id} is running. It also appears in Backup jobs.` });
      },
      onError(err) {
        toast({ tone: "danger", title: "Backup not started", description: err.message, duration: 8000 });
      },
    });
  };

  return (
    <>
      <p className={styles.footNote}>Runs outside the {w.sla.frequency.toLowerCase()} schedule.</p>
      <Button variant="primary" icon="play" loading={loading} disabled={running && !loading} onClick={onRun} data-testid="run-backup">
        {running ? "Backup running" : "Run backup now"}
      </Button>
    </>
  );
}

function DrawerSkeleton() {
  return (
    <SkeletonGroup label="Loading workload" className={styles.skeleton}>
      <div className={styles.skeletonGrid}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <Skeleton width={70} height={10} />
            <Skeleton width={110} height={16} style={{ marginTop: 8 }} />
          </div>
        ))}
      </div>
      <Skeleton height={36} style={{ marginTop: 24 }} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Skeleton key={i} height={40} style={{ marginTop: 10 }} />
      ))}
    </SkeletonGroup>
  );
}
