import { z } from "zod";
import { KINDS, REGIONS, STATUSES, TIERS } from "@/lib/data/constants";

export const SORT_KEYS = ["startedAt", "workloadName", "status", "region", "durationSec", "sizeGb"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SINCE_OPTIONS = [1, 7, 14, 30] as const;

/**
 * The single source of truth for "what the jobs table is showing".
 * Used by: the URL (filters synced to query string), the GraphQL `JobFilter` input,
 * and Ask Sentinel (LLM or rule-based output is validated against it before it is applied).
 */
export const jobFilterSchema = z
  .object({
    status: z.array(z.enum(STATUSES)).max(STATUSES.length).optional(),
    region: z.array(z.enum(REGIONS)).max(REGIONS.length).optional(),
    kind: z.array(z.enum(KINDS)).max(KINDS.length).optional(),
    tier: z.array(z.enum(TIERS)).max(TIERS.length).optional(),
    sinceDays: z.number().int().min(1).max(30).optional(),
    search: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export type JobFilter = z.infer<typeof jobFilterSchema>;

export interface JobSort {
  key: SortKey;
  dir: "asc" | "desc";
}

export const DEFAULT_SORT: JobSort = { key: "startedAt", dir: "desc" };

export type ValidationResult = { ok: true; filter: JobFilter } | { ok: false; issues: string[] };

/** Validate untrusted filter input (LLM output, URL params). Dedupes arrays and drops empty ones. */
export function validateFilter(input: unknown): ValidationResult {
  const parsed = jobFilterSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((i) => `${i.path.join(".") || "filter"}: ${i.message}`) };
  }
  return { ok: true, filter: normalizeFilter(parsed.data) };
}

export function normalizeFilter(f: JobFilter): JobFilter {
  const out: JobFilter = {};
  if (f.status?.length) out.status = [...new Set(f.status)];
  if (f.region?.length) out.region = [...new Set(f.region)];
  if (f.kind?.length) out.kind = [...new Set(f.kind)];
  if (f.tier?.length) out.tier = [...new Set(f.tier)];
  if (f.sinceDays) out.sinceDays = f.sinceDays;
  if (f.search) out.search = f.search;
  return out;
}

export function isEmptyFilter(f: JobFilter): boolean {
  return Object.keys(normalizeFilter(f)).length === 0;
}
