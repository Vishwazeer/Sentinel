import { KINDS, REGIONS, STATUSES, TIERS } from "@/lib/data/constants";
import { DEFAULT_SORT, SORT_KEYS, normalizeFilter, type JobFilter, type JobSort, type SortKey } from "./schema";

type Params = { get(name: string): string | null };

function list<T extends string>(raw: string | null, allowed: readonly T[]): T[] | undefined {
  if (!raw) return undefined;
  const vals = raw
    .split(",")
    .map((v) => v.trim().toUpperCase())
    .filter((v): v is T => (allowed as readonly string[]).includes(v));
  return vals.length ? vals : undefined;
}

/** URL -> filter. Unknown values are dropped silently, so a hand-edited URL never crashes the table. */
export function filterFromParams(params: Params): JobFilter {
  const since = Number(params.get("since"));
  const q = params.get("q")?.trim();
  return normalizeFilter({
    status: list(params.get("status"), STATUSES),
    region: list(params.get("region"), REGIONS),
    kind: list(params.get("kind"), KINDS),
    tier: list(params.get("tier"), TIERS),
    sinceDays: Number.isInteger(since) && since >= 1 && since <= 30 ? since : undefined,
    search: q ? q.slice(0, 80) : undefined,
  });
}

export function sortFromParams(params: Params): JobSort {
  const raw = params.get("sort");
  if (!raw) return DEFAULT_SORT;
  const [key, dir] = raw.split(":");
  if (!SORT_KEYS.includes(key as SortKey)) return DEFAULT_SORT;
  return { key: key as SortKey, dir: dir === "asc" ? "asc" : "desc" };
}

/** filter + sort -> query string (without "?"). Keeps unrelated params such as `workload`. */
export function toSearchString(filter: JobFilter, sort: JobSort, base?: URLSearchParams): string {
  const p = new URLSearchParams(base);
  for (const k of ["status", "region", "kind", "tier", "since", "q", "sort"]) p.delete(k);
  const f = normalizeFilter(filter);
  if (f.status) p.set("status", f.status.join(","));
  if (f.region) p.set("region", f.region.join(","));
  if (f.kind) p.set("kind", f.kind.join(","));
  if (f.tier) p.set("tier", f.tier.join(","));
  if (f.sinceDays) p.set("since", String(f.sinceDays));
  if (f.search) p.set("q", f.search);
  if (sort.key !== DEFAULT_SORT.key || sort.dir !== DEFAULT_SORT.dir) p.set("sort", `${sort.key}:${sort.dir}`);
  return p.toString().replace(/%2C/g, ",").replace(/%3A/g, ":");
}
