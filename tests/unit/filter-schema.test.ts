import { describe, expect, it } from "vitest";
import { validateFilter } from "@/lib/jobs/schema";
import { filterFromParams, sortFromParams, toSearchString } from "@/lib/jobs/url";
import { buildGraphQL } from "@/lib/ask/graphql";
import { describeFilter } from "@/lib/ask/describe";

describe("validateFilter (Zod)", () => {
  it("accepts a valid filter and dedupes values", () => {
    const r = validateFilter({ status: ["FAILED", "FAILED"], region: ["MUMBAI"], sinceDays: 7 });
    expect(r).toEqual({ ok: true, filter: { status: ["FAILED"], region: ["MUMBAI"], sinceDays: 7 } });
  });

  it("rejects values outside the schema enums", () => {
    const r = validateFilter({ status: ["EXPLODED"], region: ["MARS"] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join(" ")).toMatch(/status/);
  });

  it("rejects unknown keys so model output cannot smuggle extra fields", () => {
    expect(validateFilter({ status: ["FAILED"], dropTable: true }).ok).toBe(false);
  });

  it("rejects out-of-range time windows", () => {
    expect(validateFilter({ sinceDays: 90 }).ok).toBe(false);
    expect(validateFilter({ sinceDays: 0 }).ok).toBe(false);
    expect(validateFilter({ sinceDays: 2.5 }).ok).toBe(false);
  });

  it("drops empty arrays", () => {
    expect(validateFilter({ status: [], kind: ["SAAS"] })).toEqual({ ok: true, filter: { kind: ["SAAS"] } });
  });
});

describe("URL sync", () => {
  it("round-trips filter and sort through the query string", () => {
    const filter = { status: ["FAILED" as const], region: ["MUMBAI" as const, "BANGALORE" as const], sinceDays: 7, search: "prod" };
    const sort = { key: "durationSec" as const, dir: "asc" as const };
    const qs = toSearchString(filter, sort);
    expect(qs).toBe("status=FAILED&region=MUMBAI,BANGALORE&since=7&q=prod&sort=durationSec:asc");
    const p = new URLSearchParams(qs);
    expect(filterFromParams(p)).toEqual(filter);
    expect(sortFromParams(p)).toEqual(sort);
  });

  it("ignores junk in hand-edited URLs", () => {
    const p = new URLSearchParams("status=failed,nope&since=400&sort=evil:asc");
    expect(filterFromParams(p)).toEqual({ status: ["FAILED"] });
    expect(sortFromParams(p)).toEqual({ key: "startedAt", dir: "desc" });
  });

  it("keeps unrelated params such as the open workload", () => {
    expect(toSearchString({ kind: ["SAAS"] }, { key: "startedAt", dir: "desc" }, new URLSearchParams("workload=wl-0001"))).toBe("workload=wl-0001&kind=SAAS");
  });
});

describe("Ask output helpers", () => {
  it("renders the equivalent GraphQL operation", () => {
    const q = buildGraphQL({ status: ["FAILED"], region: ["MUMBAI"], sinceDays: 7 });
    expect(q).toContain("backupJobs(first: 50, filter: { status: [FAILED], region: [MUMBAI], sinceDays: 7 })");
  });

  it("describes filters in plain language", () => {
    expect(describeFilter({ kind: ["DATABASE"], sinceDays: 1 })).toBe("All jobs on databases from the last 24 hours.");
  });
});
