import type { JobStatus, RegionCode, SlaTier, WorkloadKind } from "@/lib/data/constants";
import { normalizeFilter, type JobFilter } from "@/lib/jobs/schema";
import { describeFilter } from "./describe";

export interface ParseMatch {
  /** The words in the question that produced this constraint. */
  text: string;
  field: keyof JobFilter;
}

export interface ParseResult {
  understood: boolean;
  filter: JobFilter;
  matches: ParseMatch[];
  explanation: string;
  notes: string[];
}

type Rule<T> = { re: RegExp; values: T[] };

const STATUS_RULES: Rule<JobStatus>[] = [
  { re: /\b(problems?|issues?|unhealthy|trouble)\b/, values: ["FAILED", "WARNING"] },
  { re: /\b(unsuccessful|fail(?:s|ed|ing|ures?)?|errors?|errored|broken|crash(?:ed|es)?)\b/, values: ["FAILED"] },
  { re: /\b(succeed(?:ed)?|successful|success(?:es)?|completed?|passed|healthy|ok)\b/, values: ["SUCCEEDED"] },
  { re: /\b(warnings?|warned|partial(?:ly)?|degraded)\b/, values: ["WARNING"] },
  { re: /\b(running|in[- ]progress|in[- ]flight|ongoing|active)\b/, values: ["RUNNING"] },
];

const REGION_RULES: Rule<RegionCode>[] = [
  { re: /\b(mumbai|bombay|in-west-1)\b/, values: ["MUMBAI"] },
  { re: /\b(bangalore|bengaluru|blr|in-south-1)\b/, values: ["BANGALORE"] },
  { re: /\b(frankfurt|germany|eu-central-1)\b/, values: ["FRANKFURT"] },
  { re: /\b(virginia|us-east-1|us[- ]east)\b/, values: ["VIRGINIA"] },
  { re: /\b(india|indian)\b/, values: ["MUMBAI", "BANGALORE"] },
  { re: /\b(europe|european|eu|emea)\b/, values: ["FRANKFURT"] },
  { re: /\b(usa|america|united states|north america)\b/, values: ["VIRGINIA"] },
];

const KIND_RULES: Rule<WorkloadKind>[] = [
  { re: /\b(databases?|dbs?|postgres(?:ql)?|mysql|sql|ledgers?)\b/, values: ["DATABASE"] },
  { re: /\b(servers?|vms?|virtual machines?|hosts?|machines?)\b/, values: ["SERVER"] },
  { re: /\b(saas|mailbox(?:es)?|mail|tenants?|crm|drives?|wikis?|ticketing|chat)\b/, values: ["SAAS"] },
];

const TIER_RULES: Rule<SlaTier>[] = [
  { re: /\b(platinum|tier[- ]?0)\b/, values: ["PLATINUM"] },
  { re: /\bgold\b/, values: ["GOLD"] },
  { re: /\bsilver\b/, values: ["SILVER"] },
  { re: /\bbronze\b/, values: ["BRONZE"] },
];

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, couple: 2, few: 3,
};

const CLEAR_RE = /^(show |list )?(all|every|everything|clear|reset)( (jobs|backups|filters))?$/;

function collect<T>(text: string, rules: Rule<T>[], field: keyof JobFilter, matches: ParseMatch[]): T[] | undefined {
  const out: T[] = [];
  for (const rule of rules) {
    const m = text.match(rule.re);
    if (m) {
      out.push(...rule.values);
      matches.push({ text: m[0], field });
    }
  }
  return out.length ? [...new Set(out)] : undefined;
}

const TIME_UNIT = "(hours?|hrs?|h|days?|d|weeks?|wks?|w|months?|mo)";
const REL_RE = new RegExp(
  `\\b(?:last|past|previous|within(?: the)?(?: last)?|in the (?:last|past)|over the (?:last|past))\\s+(?:(\\d+|[a-z]+)\\s*)?${TIME_UNIT}\\b`,
);

function parseSince(text: string, matches: ParseMatch[], notes: string[]): number | undefined {
  let days: number | undefined;
  const rel = text.match(REL_RE);
  if (rel) {
    const rawN = rel[1];
    const n = rawN === undefined ? 1 : /^\d+$/.test(rawN) ? Number(rawN) : NUMBER_WORDS[rawN];
    if (n !== undefined && n > 0) {
      const unit = rel[2]!;
      if (/^h/.test(unit)) days = Math.max(1, Math.ceil(n / 24));
      else if (/^w/.test(unit)) days = n * 7;
      else if (/^mo/.test(unit)) days = n * 30;
      else days = n;
      matches.push({ text: rel[0], field: "sinceDays" });
    }
  }
  if (days === undefined) {
    const fixed: [RegExp, number][] = [
      [/\b(today|tonight|this morning|last night|24 ?h(?:ours)?)\b/, 1],
      [/\b(since yesterday|yesterday)\b/, 2],
      [/\b(this|last|past|previous) week\b|\bweekly\b/, 7],
      [/\b(fortnight|two weeks)\b/, 14],
      [/\b(this|last|past|previous) month\b|\bmonthly\b/, 30],
    ];
    for (const [re, d] of fixed) {
      const m = text.match(re);
      if (m) {
        days = d;
        matches.push({ text: m[0], field: "sinceDays" });
        break;
      }
    }
  }
  if (days !== undefined && days > 30) {
    notes.push("Sentinel keeps 30 days of job history, so the range was capped at 30 days.");
    days = 30;
  }
  return days;
}

function parseSearch(raw: string, text: string, matches: ParseMatch[]): string | undefined {
  const quoted = raw.match(/["“]([^"”]{2,80})["”]/);
  if (quoted) {
    matches.push({ text: quoted[0], field: "search" });
    return quoted[1]!.trim();
  }
  const ident = text.match(/\b((?:prod|stg|dr)-[a-z]+-[a-z]{3}-\d{3}|wl-\d{4}|j-\d{6})\b/);
  if (ident) {
    matches.push({ text: ident[0], field: "search" });
    return ident[1]!;
  }
  const named = text.match(/\b(?:named|called|matching|containing)\s+([a-z0-9][a-z0-9-]{1,40})\b/);
  if (named) {
    matches.push({ text: named[0], field: "search" });
    return named[1]!;
  }
  return undefined;
}

/**
 * Deterministic natural-language -> JobFilter parser. This is the default path (no API key needed)
 * and the fallback when an LLM call fails or returns something that does not validate.
 */
export function parseQuery(input: string): ParseResult {
  const raw = input.trim().slice(0, 300);
  const text = raw.toLowerCase().replace(/[?!.,;:()]/g, " ").replace(/\s+/g, " ").trim();
  const matches: ParseMatch[] = [];
  const notes: string[] = [];

  if (!text) return { understood: false, filter: {}, matches, explanation: "", notes };
  if (CLEAR_RE.test(text)) {
    return { understood: true, filter: {}, matches: [], explanation: "All jobs from the last 30 days.", notes };
  }

  const search = parseSearch(raw, text, matches);
  // Remove the search term before keyword matching so "prod-pg-mum-101" does not also read as "Mumbai databases".
  const scrubbed = search ? text.replace(search.toLowerCase(), " ") : text;

  const filter = normalizeFilter({
    status: collect(scrubbed, STATUS_RULES, "status", matches),
    region: collect(scrubbed, REGION_RULES, "region", matches),
    kind: collect(scrubbed, KIND_RULES, "kind", matches),
    tier: collect(scrubbed, TIER_RULES, "tier", matches),
    sinceDays: parseSince(scrubbed, matches, notes),
    search,
  });

  const understood = Object.keys(filter).length > 0;
  return { understood, filter, matches, explanation: understood ? describeFilter(filter) : "", notes };
}
