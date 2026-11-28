"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnomalyStatusBadge, SeverityBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/State";
import { useToast } from "@/components/ui/Toast";
import { useWorkloadLink } from "@/components/shell/useWorkloadLink";
import { ANOMALY_KIND_LABEL, KIND_LABEL, SEVERITIES, SEVERITY_LABEL, TIER_LABEL, type AnomalyStatus, type Severity } from "@/lib/data/constants";
import { formatDateTime, formatInt, formatRelative } from "@/lib/format";
import { useAnomaliesQuery, type AnomaliesQuery } from "@/lib/graphql/generated";
import styles from "./AnomaliesView.module.css";

type Anomaly = AnomaliesQuery["anomalies"][number];
type Scope = "active" | "all";

const ACTIVE: AnomalyStatus[] = ["OPEN", "INVESTIGATING"];
const OVERRIDES_KEY = "sentinel.anomalyOverrides";
const VALID_STATUSES = new Set<AnomalyStatus>(["OPEN", "INVESTIGATING", "RESOLVED"]);

function readOverrides(): Record<string, AnomalyStatus> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OVERRIDES_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, AnomalyStatus> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && VALID_STATUSES.has(v as AnomalyStatus)) {
        out[k] = v as AnomalyStatus;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeOverrides(next: Record<string, AnomalyStatus>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(next));
  } catch {
    /* private mode or storage quota exceeded */
  }
}

export function AnomaliesView() {
  const [scope, setScope] = useState<Scope>("active");
  const { data, error, refetch } = useAnomaliesQuery({ variables: { status: scope === "active" ? ACTIVE : null } });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Triage changes are persisted in localStorage across reloads: the mock API is read-only for anomalies.
  const [overrides, setOverrides] = useState<Record<string, AnomalyStatus>>({});

  useEffect(() => {
    setOverrides(readOverrides());
  }, []);

  const updateOverride = useCallback((id: string, status: AnomalyStatus) => {
    setOverrides((prev) => {
      const next = { ...prev, [id]: status };
      writeOverrides(next);
      return next;
    });
  }, []);

  const list = useMemo(() => (data?.anomalies ?? []).map((a) => (overrides[a.id] ? { ...a, status: overrides[a.id]! } : a)), [data, overrides]);
  const groups = useMemo(() => SEVERITIES.map((s) => ({ severity: s, items: list.filter((a) => a.severity === s) })), [list]);
  const selected = list.find((a) => a.id === selectedId) ?? list[0] ?? null;

  return (
    <>
      <PageHeader
        title="Anomalies"
        description="Signals raised while scanning snapshots: encryption spikes, mass deletions, unusual access and backup gaps. Grouped by severity, newest first."
        actions={
          <SegmentedControl
            label="Anomaly scope"
            options={[
              { value: "active", label: "Open and investigating" },
              { value: "all", label: "All 30 days" },
            ]}
            value={scope}
            onChange={(v) => setScope(v)}
          />
        }
      />
      {error && !data ? (
        <Card>
          <ErrorState title="Anomalies did not load" message={error.message} onRetry={() => void refetch()} />
        </Card>
      ) : !data ? (
        <AnomalySkeleton />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon="shield" title="Nothing needs attention">
            No open anomalies. Switch to all 30 days to review resolved ones.
          </EmptyState>
        </Card>
      ) : (
        <div className={styles.layout}>
          <div className={styles.groups}>
            {groups.map((g) =>
              g.items.length ? (
                <section key={g.severity} className={styles.group} aria-labelledby={`sev-${g.severity}`}>
                  <header className={styles.groupHead}>
                    <span className={`${styles.sevMark} ${styles[g.severity.toLowerCase()]}`} aria-hidden="true" />
                    <h2 id={`sev-${g.severity}`}>{SEVERITY_LABEL[g.severity]}</h2>
                    <span className="mono faint">{g.items.length}</span>
                  </header>
                  <ol className={styles.timeline}>
                    {g.items.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          className={styles.item}
                          aria-pressed={selected?.id === a.id}
                          onClick={() => setSelectedId(a.id)}
                          data-testid="anomaly-item"
                        >
                          <span className={`${styles.node} ${styles[g.severity.toLowerCase()]}`} aria-hidden="true" />
                          <span className={`${styles.time} mono`}>
                            {formatDateTime(a.detectedAt)}
                            <span className="faint">{formatRelative(a.detectedAt)}</span>
                          </span>
                          <span className={styles.itemMain}>
                            <span className={styles.itemTitle}>
                              {ANOMALY_KIND_LABEL[a.kind]}
                              <span className="muted"> on {a.workload.name}</span>
                            </span>
                            <span className={styles.itemSummary}>{a.summary}</span>
                          </span>
                          <AnomalyStatusBadge status={a.status} />
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null,
            )}
          </div>
          {selected ? <SidePanel a={selected} onStatus={(s) => updateOverride(selected.id, s)} /> : null}
        </div>
      )}
    </>
  );
}

function SidePanel({ a, onStatus }: { a: Anomaly; onStatus: (s: AnomalyStatus) => void }) {
  const link = useWorkloadLink();
  const { toast } = useToast();
  const set = (s: AnomalyStatus, verb: string) => {
    onStatus(s);
    toast({ tone: "success", title: `${a.id} ${verb}`, description: `${ANOMALY_KIND_LABEL[a.kind]} on ${a.workload.name}.` });
  };
  return (
    <aside className={styles.panel} aria-label={`Anomaly ${a.id}`}>
      <div className={styles.panelHead}>
        <div className={styles.panelBadges}>
          <SeverityBadge severity={a.severity as Severity} />
          <AnomalyStatusBadge status={a.status} />
          <span className="mono faint">{a.id}</span>
        </div>
        <h2 className={styles.panelTitle}>{ANOMALY_KIND_LABEL[a.kind]}</h2>
        <p className={styles.panelSummary}>{a.summary}</p>
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>Detected</dt>
          <dd className="mono">{formatDateTime(a.detectedAt)} UTC</dd>
        </div>
        <div>
          <dt>Files affected</dt>
          <dd className="mono">{a.filesAffected ? formatInt(a.filesAffected) : "Not applicable"}</dd>
        </div>
        <div>
          <dt>Workload</dt>
          <dd>{a.workload.name}</dd>
        </div>
        <div>
          <dt>Type and region</dt>
          <dd>
            {KIND_LABEL[a.workload.kind]}, {a.workload.region.name}
          </dd>
        </div>
        <div>
          <dt>SLA</dt>
          <dd>{TIER_LABEL[a.workload.sla.tier]}</dd>
        </div>
      </dl>
      {a.severity === "CRITICAL" && a.status !== "RESOLVED" ? (
        <p className={styles.warning}>
          <Icon name="alert" size={14} /> On-demand backups for this workload are paused until this is resolved, so a clean snapshot is not overwritten.
        </p>
      ) : null}
      <div className={styles.panelActions}>
        <Button variant="primary" icon="external" onClick={() => link.open(a.workload.id)}>
          Open workload
        </Button>
        {a.status === "OPEN" ? (
          <Button onClick={() => set("INVESTIGATING", "marked as investigating")}>Start investigating</Button>
        ) : null}
        {a.status !== "RESOLVED" ? (
          <Button variant="ghost" icon="check" onClick={() => set("RESOLVED", "resolved")}>
            Resolve
          </Button>
        ) : null}
      </div>
    </aside>
  );
}

function AnomalySkeleton() {
  return (
    <SkeletonGroup label="Loading anomalies" className={styles.layout}>
      <div className={styles.groups}>
        {[0, 1].map((g) => (
          <div key={g} className={styles.group}>
            <Skeleton width={120} height={14} />
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} style={{ marginTop: 12 }} />
            ))}
          </div>
        ))}
      </div>
      <div className={styles.panel}>
        <Skeleton width={160} height={18} />
        <Skeleton height={60} style={{ marginTop: 16 }} />
        <Skeleton height={160} style={{ marginTop: 16 }} />
      </div>
    </SkeletonGroup>
  );
}
