"use client";

import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Ring } from "@/components/ui/Ring";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { ErrorBoundary, ErrorState } from "@/components/ui/State";
import { SeverityBadge, StatusBadge } from "@/components/ui/Badge";
import { useWorkloadLink } from "@/components/shell/useWorkloadLink";
import { KIND_LABEL, SEVERITY_LABEL, TIER_LABEL, type Severity } from "@/lib/data/constants";
import { formatInt, formatPercent, formatRelative } from "@/lib/format";
import { useOverviewQuery, type OverviewQuery } from "@/lib/graphql/generated";
import { useCountUp } from "@/lib/hooks/useCountUp";
import { TrendChart } from "./TrendChart";
import styles from "./Overview.module.css";

type Data = OverviewQuery;

const SEVERITY_VAR: Record<Severity, string> = { CRITICAL: "var(--danger)", HIGH: "var(--warning)", MEDIUM: "var(--info)", LOW: "var(--text-faint)" };
const REGION_SHADE = ["var(--accent)", "color-mix(in srgb, var(--accent) 65%, var(--bg))", "color-mix(in srgb, var(--accent) 40%, var(--bg))", "color-mix(in srgb, var(--accent) 22%, var(--bg))"];

export function Overview() {
  const { data, error, refetch } = useOverviewQuery();

  return (
    <>
      <PageHeader
        title="Overview"
        description="Fleet posture at the reference clock. Success rates count warnings as completed and leave running jobs out."
      />
      {error && !data ? (
        <Card>
          <ErrorState title="Overview data did not load" message={error.message} onRetry={() => void refetch()} />
        </Card>
      ) : !data ? (
        <OverviewSkeleton />
      ) : (
        <OverviewBody data={data} />
      )}
    </>
  );
}

function OverviewBody({ data }: { data: Data }) {
  const o = data.overview;
  const rate = useCountUp(o.successRate * 100);
  const tb = useCountUp(o.protectedTb);
  const anomalies = useCountUp(o.openAnomalies);
  const delta = (o.successRate - o.successRatePrev) * 100;
  const totalTb = data.regions.reduce((s, r) => s + r.protectedTb, 0);
  const maxSev = Math.max(1, ...o.anomaliesBySeverity.map((s) => s.count));

  return (
    <div className={styles.grid}>
      <Card className={`${styles.kpi} ${styles.span3}`}>
        <p className={styles.kpiLabel}>Backup success, last 7 days</p>
        <p className={`${styles.kpiValue} mono`} data-testid="kpi-success">
          {rate.toFixed(1)}
          <span className={styles.unit}>%</span>
        </p>
        <p className={`${styles.kpiFoot} ${delta < 0 ? styles.down : styles.up}`}>
          <Icon name={delta < 0 ? "arrowDown" : "arrowUp"} size={13} />
          <span className="mono">{Math.abs(delta).toFixed(2)} pts</span>
          <span className="muted">vs previous 7 days</span>
        </p>
      </Card>

      <Card className={`${styles.kpi} ${styles.span3}`}>
        <p className={styles.kpiLabel}>SLA compliance by policy</p>
        <div className={styles.rings}>
          {data.slaPolicies.map((p) => (
            <div key={p.id} className={styles.ring}>
              <Ring value={p.compliance} label={`${TIER_LABEL[p.tier]} SLA`} />
              <span className={`${styles.ringValue} mono`}>{Math.round(p.compliance * 100)}%</span>
              <span className={styles.ringLabel}>{TIER_LABEL[p.tier]}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className={`${styles.kpi} ${styles.span3}`}>
        <p className={styles.kpiLabel}>Protected data</p>
        <p className={`${styles.kpiValue} mono`}>
          {tb.toFixed(1)}
          <span className={styles.unit}>TB</span>
        </p>
        <div className={styles.stack} role="img" aria-label={data.regions.map((r) => `${r.name} ${r.protectedTb.toFixed(1)} TB`).join(", ")}>
          {data.regions.map((r, i) => (
            <span key={r.id} style={{ flexGrow: r.protectedTb / totalTb, background: REGION_SHADE[i] }} title={`${r.name}: ${r.protectedTb.toFixed(1)} TB`} />
          ))}
        </div>
        <p className={`${styles.kpiFoot} muted`}>
          <span className="mono">{formatInt(o.workloadCount)}</span> workloads in {data.regions.length} regions
        </p>
      </Card>

      <Card className={`${styles.kpi} ${styles.span3}`}>
        <p className={styles.kpiLabel}>Open anomalies</p>
        <p className={`${styles.kpiValue} mono`}>{Math.round(anomalies)}</p>
        <div className={styles.sevBars}>
          {o.anomaliesBySeverity.map((s) => (
            <div key={s.severity} className={styles.sevRow}>
              <span className={styles.sevName}>{SEVERITY_LABEL[s.severity]}</span>
              <span className={styles.sevTrack}>
                <span style={{ width: `${(s.count / maxSev) * 100}%`, background: SEVERITY_VAR[s.severity] }} />
              </span>
              <span className="mono">{s.count}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className={styles.span8}>
        <CardHeader
          title="30-day backup success"
          description={`${formatInt(o.jobCount)} jobs. The line is the daily success rate; bars are failed jobs.`}
          actions={
            <Link href="/jobs?status=FAILED" className={styles.link}>
              Failed jobs
              <Icon name="chevronRight" size={14} />
            </Link>
          }
        />
        <div className={styles.chartBody}>
          <ErrorBoundary label="Trend chart">
            <TrendChart data={o.trend} />
          </ErrorBoundary>
        </div>
      </Card>

      <Card className={styles.span4}>
        <CardHeader title="Regions" description="Last 7 days" />
        <ul className={styles.regions}>
          {data.regions.map((r) => {
            const tone = r.successRate >= 0.97 ? "ok" : r.successRate >= 0.94 ? "warn" : "bad";
            return (
              <li key={r.id}>
                <Link href={`/jobs?region=${r.id}&since=7`} className={styles.region}>
                  <span className={`${styles.lamp} ${styles[tone]}`} aria-hidden="true" />
                  <span className={styles.regionName}>
                    {r.name}
                    <span className="mono faint">{r.code}</span>
                  </span>
                  <span className={styles.regionStat}>
                    <span className="mono">{formatPercent(r.successRate)}</span>
                    <span className="faint">success</span>
                  </span>
                  <span className={styles.regionStat}>
                    <span className="mono">{r.openAnomalies}</span>
                    <span className="faint">open</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className={styles.span12}>
        <CardHeader title="Top 5 at-risk workloads" description="Ranked by risk score: 7-day failure rate, open anomalies and RPO breaches." />
        <AtRiskTable rows={o.atRisk} />
      </Card>
    </div>
  );
}

function AtRiskTable({ rows }: { rows: Data["overview"]["atRisk"] }) {
  const link = useWorkloadLink();
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Workload</th>
            <th scope="col">Region</th>
            <th scope="col">SLA</th>
            <th scope="col">Last backup</th>
            <th scope="col" className={styles.num}>
              Fail rate 7d
            </th>
            <th scope="col">Open anomalies</th>
            <th scope="col">Risk</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => {
            const open = w.anomalies.filter((a) => a.status !== "RESOLVED");
            const worst = open.find((a) => a.severity === "CRITICAL") ?? open.find((a) => a.severity === "HIGH") ?? open[0];
            return (
              <tr key={w.id}>
                <td>
                  <button className={styles.rowLink} onClick={() => link.open(w.id)} data-testid="at-risk-row">
                    <Icon name={w.kind === "DATABASE" ? "database" : w.kind === "SAAS" ? "cloud" : "server"} size={15} />
                    <span className={styles.wlName}>{w.name}</span>
                    <span className="faint">{KIND_LABEL[w.kind]}</span>
                  </button>
                </td>
                <td>{w.region.name}</td>
                <td>{TIER_LABEL[w.sla.tier]}</td>
                <td>
                  <span className={styles.last}>
                    <StatusBadge status={w.lastBackupStatus} />
                    <span className="mono faint">{w.lastBackupAt ? formatRelative(w.lastBackupAt) : "never"}</span>
                  </span>
                </td>
                <td className={`${styles.num} mono`}>{formatPercent(w.failureRate7d)}</td>
                <td>{worst ? <SeverityBadge severity={worst.severity} /> : <span className="faint">None</span>}{open.length > 1 ? <span className="mono faint"> +{open.length - 1}</span> : null}</td>
                <td>
                  <span className={styles.risk}>
                    <span className={styles.riskTrack}>
                      <span style={{ width: `${w.riskScore}%` }} />
                    </span>
                    <span className="mono">{w.riskScore}</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <SkeletonGroup label="Loading overview" className={styles.grid}>
      {[0, 1, 2, 3].map((i) => (
        <Card key={i} className={`${styles.kpi} ${styles.span3}`}>
          <Skeleton width={140} height={12} />
          <Skeleton width={120} height={32} style={{ marginTop: 14 }} />
          <Skeleton width="70%" height={10} style={{ marginTop: 16 }} />
        </Card>
      ))}
      <Card className={styles.span8}>
        <div style={{ padding: 20 }}>
          <Skeleton width={180} height={14} />
          <Skeleton height={220} style={{ marginTop: 20 }} />
        </div>
      </Card>
      <Card className={styles.span4}>
        <div style={{ padding: 20, display: "grid", gap: 16 }}>
          <Skeleton width={90} height={14} />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={36} />
          ))}
        </div>
      </Card>
      <Card className={styles.span12}>
        <div style={{ padding: 20, display: "grid", gap: 12 }}>
          <Skeleton width={200} height={14} />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={28} />
          ))}
        </div>
      </Card>
    </SkeletonGroup>
  );
}
