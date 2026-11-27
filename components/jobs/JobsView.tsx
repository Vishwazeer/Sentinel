"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Chip, Kbd } from "@/components/ui/Chip";
import { FilterMenu } from "@/components/ui/FilterMenu";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/State";
import { filterChips } from "@/components/ask/AskSentinel";
import { usePreferences } from "@/components/shell/Preferences";
import { useWorkloadLink } from "@/components/shell/useWorkloadLink";
import { KINDS, KIND_LABEL, REGIONS, REGION_META, STATUSES, STATUS_LABEL, TIERS, TIER_LABEL, JOB_COUNT } from "@/lib/data/constants";
import { getDataset, type Job } from "@/lib/data/dataset";
import { formatDateTime, formatDuration, formatInt, formatSize } from "@/lib/format";
import { computeFacets, filterJobs, sortJobs } from "@/lib/jobs/filter";
import { localJobs } from "@/lib/jobs/localJobs";
import type { JobFilter, SortKey } from "@/lib/jobs/schema";
import { useJobFilters } from "./useJobFilters";
import styles from "./JobsView.module.css";

const COLUMNS: { key: SortKey | null; label: string; align?: "right" }[] = [
  { key: null, label: "Job" },
  { key: "workloadName", label: "Workload" },
  { key: null, label: "Type" },
  { key: "region", label: "Region" },
  { key: null, label: "SLA" },
  { key: "status", label: "Status" },
  { key: "startedAt", label: "Started (UTC)" },
  { key: "durationSec", label: "Duration", align: "right" },
  { key: "sizeGb", label: "Size", align: "right" },
];

const SINCE = [
  { value: "1", label: "24h" },
  { value: "7", label: "7d" },
  { value: "14", label: "14d" },
  { value: "30", label: "30d" },
];

export function JobsView() {
  const [seed, setSeed] = useState<Job[] | null>(null);
  const extra = useSyncExternalStore(localJobs.subscribe, localJobs.getSnapshot, localJobs.getServerSnapshot);
  const { filter, sort, setFilter, setSort } = useJobFilters();

  // Generate the 100k jobs after first paint so the skeleton shows immediately.
  useEffect(() => {
    const t = setTimeout(() => setSeed(getDataset().jobs), 0);
    return () => clearTimeout(t);
  }, []);

  const all = useMemo(() => (seed ? (extra.length ? [...extra, ...seed] : seed) : null), [seed, extra]);
  const deferredFilter = useDeferredValue(filter);
  const deferredSort = useDeferredValue(sort);

  const result = useMemo(() => {
    if (!all) return null;
    const t0 = performance.now();
    const rows = sortJobs(filterJobs(all, deferredFilter), deferredSort);
    const facets = computeFacets(all, deferredFilter);
    return { rows, facets, ms: performance.now() - t0 };
  }, [all, deferredFilter, deferredSort]);

  const stale = filter !== deferredFilter || sort !== deferredSort;

  return (
    <>
      <PageHeader
        title="Backup jobs"
        description="Every job from the last 30 days. Filters live in the URL, so a filtered view can be shared or bookmarked."
        actions={
          result ? (
            <p className={styles.count} aria-live="polite" data-testid="jobs-count">
              <span className="mono">{formatInt(result.rows.length)}</span>
              <span className="muted"> of {formatInt(all!.length)} jobs</span>
              <span className={`${styles.timing} mono`}>{result.ms.toFixed(0)} ms</span>
            </p>
          ) : null
        }
      />
      <Toolbar filter={filter} setFilter={setFilter} facets={result?.facets} />
      <div className={`${styles.tableCard} ${stale ? styles.stale : ""}`}>
        {result ? (
          result.rows.length ? (
            <JobsTable rows={result.rows} sort={sort} setSort={setSort} total={result.rows.length} />
          ) : (
            <EmptyState
              icon="filter"
              title="No jobs match these filters"
              action={
                <Button size="sm" icon="close" onClick={() => setFilter({})}>
                  Clear all filters
                </Button>
              }
            >
              Widen the time range or remove a filter. {filter.search ? `Search is “${filter.search}”.` : ""}
            </EmptyState>
          )
        ) : (
          <TableSkeleton />
        )}
      </div>
    </>
  );
}

function Toolbar({ filter, setFilter, facets }: { filter: JobFilter; setFilter: (f: JobFilter, mode?: "push" | "replace") => void; facets?: ReturnType<typeof computeFacets> }) {
  const [text, setText] = useState(filter.search ?? "");
  const urlSearch = filter.search ?? "";
  const filterRef = useRef(filter);
  filterRef.current = filter;

  // Keep the box in sync when the URL changes from elsewhere (Ask Sentinel, back button, chip removal).
  useEffect(() => setText(urlSearch), [urlSearch]);

  useEffect(() => {
    if (text.trim() === urlSearch) return;
    const t = setTimeout(() => setFilter({ ...filterRef.current, search: text.trim() || undefined }, "replace"), 180);
    return () => clearTimeout(t);
  }, [text, urlSearch, setFilter]);

  const chips = filterChips(filter);
  const remove = (field: keyof JobFilter, value?: string) => {
    const next: JobFilter = { ...filter };
    const cur = next[field];
    if (Array.isArray(cur) && value) (next as Record<string, unknown>)[field] = (cur as string[]).filter((v) => v !== value);
    else delete next[field];
    setFilter(next);
  };

  const opts = <T extends string>(values: readonly T[], labels: Record<T, string>, field: "status" | "region" | "kind" | "tier") =>
    values.map((v) => ({ value: v, label: labels[v], count: facets?.[field][v] ?? 0 }));

  return (
    <div className={styles.toolbar}>
      <div className={styles.controls}>
        <div className={styles.search}>
          <Icon name="search" size={15} />
          <label htmlFor="jobs-search" className="sr-only">
            Search jobs by workload name or job ID
          </label>
          <input
            id="jobs-search"
            data-search-target
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setText("");
                (e.target as HTMLInputElement).blur();
              }
            }}
            placeholder="Search workload or job ID"
            autoComplete="off"
            spellCheck={false}
          />
          <Kbd>/</Kbd>
        </div>
        <FilterMenu label="Status" options={opts(STATUSES, STATUS_LABEL, "status")} selected={filter.status ?? []} onChange={(v) => setFilter({ ...filter, status: v })} />
        <FilterMenu
          label="Region"
          options={opts(REGIONS, Object.fromEntries(REGIONS.map((r) => [r, REGION_META[r].name])) as Record<(typeof REGIONS)[number], string>, "region")}
          selected={filter.region ?? []}
          onChange={(v) => setFilter({ ...filter, region: v })}
        />
        <FilterMenu label="Type" options={opts(KINDS, KIND_LABEL, "kind")} selected={filter.kind ?? []} onChange={(v) => setFilter({ ...filter, kind: v })} />
        <FilterMenu label="SLA" options={opts(TIERS, TIER_LABEL, "tier")} selected={filter.tier ?? []} onChange={(v) => setFilter({ ...filter, tier: v })} />
        <div className={styles.since}>
          <SegmentedControl
            label="Time range"
            size="sm"
            options={SINCE}
            value={String(filter.sinceDays ?? 30)}
            onChange={(v) => setFilter({ ...filter, sinceDays: v === "30" ? undefined : Number(v) })}
          />
        </div>
      </div>
      {chips.length ? (
        <div className={styles.chips} aria-label="Active filters">
          {chips.map((c) => (
            <Chip key={`${c.field}-${c.value ?? ""}`} label={c.label} value={c.text} onRemove={() => remove(c.field, c.value)} />
          ))}
          <button type="button" className={styles.clearAll} onClick={() => setFilter({})}>
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}

function JobsTable({ rows, sort, setSort, total }: { rows: Job[]; sort: { key: SortKey; dir: "asc" | "desc" }; setSort: (s: { key: SortKey; dir: "asc" | "desc" }) => void; total: number }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { density } = usePreferences();
  const rowH = density === "compact" ? 32 : 40;
  const link = useWorkloadLink();

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowH,
    overscan: 14,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [rowH, virtualizer]);

  // New result set: back to the top.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [rows]);

  const onSort = (key: SortKey) => {
    if (sort.key === key) setSort({ key, dir: sort.dir === "desc" ? "asc" : "desc" });
    else setSort({ key, dir: key === "workloadName" || key === "region" || key === "status" ? "asc" : "desc" });
  };

  return (
    <div className={styles.scroller} ref={scrollRef} role="table" aria-label="Backup jobs" aria-rowcount={total + 1} data-testid="jobs-table">
      <div className={styles.inner}>
        <div className={`${styles.row} ${styles.head}`} role="row" aria-rowindex={1}>
          {COLUMNS.map((c) => {
            const active = c.key && sort.key === c.key;
            return (
              <div
                key={c.label}
                role="columnheader"
                className={`${styles.cell} ${c.align === "right" ? styles.right : ""}`}
                aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
              >
                {c.key ? (
                  <button type="button" className={`${styles.sortButton} ${active ? styles.sorted : ""}`} onClick={() => onSort(c.key!)}>
                    {c.label}
                    <Icon name={active && sort.dir === "asc" ? "arrowUp" : "arrowDown"} size={12} className={styles.sortIcon} />
                  </button>
                ) : (
                  c.label
                )}
              </div>
            );
          })}
        </div>
        <div role="rowgroup" style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
          {virtualizer.getVirtualItems().map((v) => {
            const j = rows[v.index]!;
            return (
              <div
                key={j.id}
                role="row"
                aria-rowindex={v.index + 2}
                className={`${styles.row} ${styles.body}`}
                style={{ height: rowH, transform: `translateY(${v.start}px)` }}
                data-status={j.status}
              >
                <div role="cell" className={`${styles.cell} mono faint`}>
                  {j.id}
                </div>
                <div role="cell" className={styles.cell}>
                  <button type="button" className={styles.wl} onClick={() => link.open(j.workloadId)} title={`Open ${j.workloadName}`}>
                    {j.workloadName}
                  </button>
                </div>
                <div role="cell" className={`${styles.cell} muted`}>
                  {KIND_LABEL[j.kind]}
                </div>
                <div role="cell" className={styles.cell}>
                  {REGION_META[j.region].name}
                </div>
                <div role="cell" className={`${styles.cell} muted`}>
                  {TIER_LABEL[j.tier]}
                </div>
                <div role="cell" className={styles.cell}>
                  <StatusBadge status={j.status} />
                </div>
                <div role="cell" className={`${styles.cell} mono`}>
                  {formatDateTime(j.startedAt)}
                </div>
                <div role="cell" className={`${styles.cell} ${styles.right} mono muted`}>
                  {formatDuration(j.durationSec)}
                </div>
                <div role="cell" className={`${styles.cell} ${styles.right} mono muted`}>
                  {formatSize(j.sizeGb)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TableSkeleton() {
  return (
    <SkeletonGroup label={`Generating ${formatInt(JOB_COUNT)} jobs`} className={styles.skeleton}>
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className={styles.skeletonRow}>
          <Skeleton width={70} />
          <Skeleton width={`${40 + ((i * 37) % 40)}%`} />
          <Skeleton width={60} />
          <Skeleton width={80} />
        </div>
      ))}
    </SkeletonGroup>
  );
}
