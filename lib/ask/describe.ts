import { KIND_LABEL, REGION_META, STATUS_LABEL, TIER_LABEL } from "@/lib/data/constants";
import type { JobFilter } from "@/lib/jobs/schema";

function join(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

/** Human sentence for a filter, e.g. "Failed jobs on databases in Mumbai from the last 7 days." */
export function describeFilter(f: JobFilter): string {
  const status = f.status?.length ? join(f.status.map((s) => STATUS_LABEL[s].toLowerCase())) + " jobs" : "all jobs";
  const parts: string[] = [status.charAt(0).toUpperCase() + status.slice(1)];
  if (f.kind?.length) parts.push(`on ${join(f.kind.map((k) => (k === "SAAS" ? "SaaS apps" : KIND_LABEL[k].toLowerCase() + "s")))}`);
  if (f.tier?.length) parts.push(`under ${join(f.tier.map((t) => TIER_LABEL[t]))} SLA`);
  if (f.region?.length) parts.push(`in ${join(f.region.map((r) => REGION_META[r].name))}`);
  if (f.search) parts.push(`matching “${f.search}”`);
  if (f.sinceDays) parts.push(f.sinceDays === 1 ? "from the last 24 hours" : `from the last ${f.sinceDays} days`);
  return parts.join(" ") + ".";
}
