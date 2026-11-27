import { DATA_NOW, DAY, STATUSES, REGIONS } from "@/lib/data/constants";
import type { Job } from "@/lib/data/dataset";
import type { JobFilter, JobSort } from "./schema";

export function matchesFilter(job: Job, f: JobFilter, cutoff: number, needle: string): boolean {
  if (f.status && !f.status.includes(job.status)) return false;
  if (f.region && !f.region.includes(job.region)) return false;
  if (f.kind && !f.kind.includes(job.kind)) return false;
  if (f.tier && !f.tier.includes(job.tier)) return false;
  if (job.startedAt < cutoff) return false;
  if (needle && !job.workloadName.toLowerCase().includes(needle) && !job.id.toLowerCase().includes(needle) && job.workloadId !== needle) return false;
  return true;
}

export function filterJobs(jobs: readonly Job[], f: JobFilter, now = DATA_NOW): Job[] {
  const cutoff = f.sinceDays ? now - f.sinceDays * DAY : -Infinity;
  const needle = f.search?.trim().toLowerCase() ?? "";
  const out: Job[] = [];
  for (const job of jobs) if (matchesFilter(job, f, cutoff, needle)) out.push(job);
  return out;
}

const STATUS_ORDER = Object.fromEntries(STATUSES.map((s, i) => [s, i]));
const REGION_ORDER = Object.fromEntries(REGIONS.map((r, i) => [r, i]));

/** Input is assumed sorted by startedAt desc (the dataset order), so that sort is free. */
export function sortJobs(jobs: Job[], sort: JobSort): Job[] {
  const { key, dir } = sort;
  if (key === "startedAt") return dir === "desc" ? jobs : [...jobs].reverse();
  const sign = dir === "asc" ? 1 : -1;
  const cmp = (a: Job, b: Job): number => {
    let d = 0;
    switch (key) {
      case "workloadName":
        d = a.workloadName < b.workloadName ? -1 : a.workloadName > b.workloadName ? 1 : 0;
        break;
      case "status":
        d = STATUS_ORDER[a.status]! - STATUS_ORDER[b.status]!;
        break;
      case "region":
        d = REGION_ORDER[a.region]! - REGION_ORDER[b.region]!;
        break;
      case "durationSec":
        d = a.durationSec - b.durationSec;
        break;
      case "sizeGb":
        d = a.sizeGb - b.sizeGb;
        break;
    }
    return d * sign || b.seq - a.seq;
  };
  return [...jobs].sort(cmp);
}

export type FacetField = "status" | "region" | "kind" | "tier";
export type Facets = Record<FacetField, Record<string, number>>;

/**
 * Facet counts in one pass: for each facet, count jobs that pass every *other* active filter,
 * so the numbers in a menu show what you would get by ticking that option.
 */
export function computeFacets(jobs: readonly Job[], f: JobFilter, now = DATA_NOW): Facets {
  const cutoff = f.sinceDays ? now - f.sinceDays * DAY : -Infinity;
  const needle = f.search?.trim().toLowerCase() ?? "";
  const facets: Facets = { status: {}, region: {}, kind: {}, tier: {} };
  for (const job of jobs) {
    if (job.startedAt < cutoff) continue;
    if (needle && !job.workloadName.toLowerCase().includes(needle) && !job.id.toLowerCase().includes(needle) && job.workloadId !== needle) continue;
    const s = !f.status || f.status.includes(job.status);
    const r = !f.region || f.region.includes(job.region);
    const k = !f.kind || f.kind.includes(job.kind);
    const t = !f.tier || f.tier.includes(job.tier);
    if (r && k && t) facets.status[job.status] = (facets.status[job.status] ?? 0) + 1;
    if (s && k && t) facets.region[job.region] = (facets.region[job.region] ?? 0) + 1;
    if (s && r && t) facets.kind[job.kind] = (facets.kind[job.kind] ?? 0) + 1;
    if (s && r && k) facets.tier[job.tier] = (facets.tier[job.tier] ?? 0) + 1;
  }
  return facets;
}
