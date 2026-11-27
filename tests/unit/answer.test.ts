// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { answer } from "@/lib/ask/answer";

afterEach(() => vi.unstubAllGlobals());

describe("answer() — Ask Sentinel pipeline", () => {
  it("uses the rule-based parser when no API key is configured", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const r = await answer("failed backups in Mumbai last 7 days", {});
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(r.source).toBe("rules");
    expect(r.understood).toBe(true);
    expect(r.filter).toEqual({ status: ["FAILED"], region: ["MUMBAI"], sinceDays: 7 });
    expect(r.graphql).toContain("status: [FAILED]");
  });

  it("uses validated LLM output when a key is present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify({ status: ["RUNNING"], kind: ["DATABASE"] }) } }] })),
    );
    const r = await answer("db jobs still going", { GROQ_API_KEY: "test-key" });
    expect(r.source).toBe("groq");
    expect(r.filter).toEqual({ status: ["RUNNING"], kind: ["DATABASE"] });
  });

  it("falls back to rules when the model returns values outside the schema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify({ status: ["ON_FIRE"], region: ["ATLANTIS"] }) } }] })),
    );
    const r = await answer("failed backups in Mumbai", { GROQ_API_KEY: "test-key" });
    expect(r.source).toBe("rules");
    expect(r.filter).toEqual({ status: ["FAILED"], region: ["MUMBAI"] });
    expect(r.notes[0]).toMatch(/did not match the job schema/);
  });

  it("falls back to rules when the model call fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    const r = await answer("running servers", { GEMINI_API_KEY: "test-key" });
    expect(r.source).toBe("rules");
    expect(r.filter).toEqual({ status: ["RUNNING"], kind: ["SERVER"] });
  });
});
