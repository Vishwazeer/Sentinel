import { describe, expect, it } from "vitest";
import { parseQuery } from "@/lib/ask/parser";

describe("parseQuery (rule-based Ask Sentinel parser)", () => {
  it("parses the headline example", () => {
    const r = parseQuery("failed backups in Mumbai last 7 days");
    expect(r.understood).toBe(true);
    expect(r.filter).toEqual({ status: ["FAILED"], region: ["MUMBAI"], sinceDays: 7 });
    expect(r.explanation).toBe("Failed jobs in Mumbai from the last 7 days.");
  });

  it.each([
    ["running database jobs", { status: ["RUNNING"], kind: ["DATABASE"] }],
    ["warnings on platinum servers this week", { status: ["WARNING"], kind: ["SERVER"], tier: ["PLATINUM"], sinceDays: 7 }],
    ["problems in Europe over the past 3 days", { status: ["FAILED", "WARNING"], region: ["FRANKFURT"], sinceDays: 3 }],
    ["SaaS app failures today", { status: ["FAILED"], kind: ["SAAS"], sinceDays: 1 }],
    ["errors in bengaluru in the last 48 hours", { status: ["FAILED"], region: ["BANGALORE"], sinceDays: 2 }],
    ["successful gold backups in india past two weeks", { status: ["SUCCEEDED"], tier: ["GOLD"], region: ["MUMBAI", "BANGALORE"], sinceDays: 14 }],
    ["failed jobs in virginia yesterday", { status: ["FAILED"], region: ["VIRGINIA"], sinceDays: 2 }],
  ])("parses %s", (q, expected) => {
    expect(parseQuery(q).filter).toEqual(expected);
  });

  it("extracts workload identifiers as search without leaking region keywords", () => {
    const r = parseQuery("failed jobs for prod-pg-mum-101");
    expect(r.filter).toEqual({ status: ["FAILED"], search: "prod-pg-mum-101" });
  });

  it("supports quoted search terms", () => {
    expect(parseQuery('jobs matching "Mail tenant"').filter.search).toBe("Mail tenant");
  });

  it("caps time ranges at the 30-day retention window and says so", () => {
    const r = parseQuery("failed backups in the last 3 months");
    expect(r.filter.sinceDays).toBe(30);
    expect(r.notes[0]).toMatch(/30 days/);
  });

  it("reports when it did not understand", () => {
    const r = parseQuery("what's for lunch");
    expect(r.understood).toBe(false);
    expect(r.filter).toEqual({});
  });

  it("treats 'show all jobs' as a reset", () => {
    const r = parseQuery("show all jobs");
    expect(r.understood).toBe(true);
    expect(r.filter).toEqual({});
  });

  it("is case and punctuation insensitive", () => {
    expect(parseQuery("FAILED backups, MUMBAI?!").filter).toEqual({ status: ["FAILED"], region: ["MUMBAI"] });
  });
});
