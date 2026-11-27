import { validateFilter, type JobFilter } from "@/lib/jobs/schema";
import { describeFilter } from "./describe";
import { buildGraphQL } from "./graphql";
import { askLlm, detectProvider } from "./llm";
import { parseQuery } from "./parser";

export interface AskResponse {
  query: string;
  understood: boolean;
  filter: JobFilter;
  explanation: string;
  notes: string[];
  graphql: string;
  source: "rules" | "groq" | "gemini";
}

export const SUGGESTED_PROMPTS = [
  "failed backups in Mumbai last 7 days",
  "running database jobs",
  "warnings on platinum servers this week",
  "problems in Europe over the past 3 days",
  "SaaS app failures today",
];

/**
 * Turns a question into a validated filter. Order: LLM (if a key is configured) -> Zod validation ->
 * rule-based parser fallback. Nothing reaches the UI without passing `validateFilter`.
 */
export async function answer(query: string, env: Record<string, string | undefined> = process.env): Promise<AskResponse> {
  const provider = detectProvider(env);
  const notes: string[] = [];

  if (provider) {
    try {
      const raw = await askLlm(provider, query, env);
      const result = validateFilter(raw);
      if (result.ok) {
        const understood = Object.keys(result.filter).length > 0;
        return {
          query,
          understood,
          filter: result.filter,
          explanation: understood ? describeFilter(result.filter) : "",
          notes,
          graphql: buildGraphQL(result.filter),
          source: provider,
        };
      }
      notes.push("The model's answer did not match the job schema, so Sentinel used its built-in parser.");
    } catch {
      notes.push("The language model did not respond in time, so Sentinel used its built-in parser.");
    }
  }

  const parsed = parseQuery(query);
  const checked = validateFilter(parsed.filter);
  const filter = checked.ok ? checked.filter : {};
  return {
    query,
    understood: parsed.understood && checked.ok,
    filter,
    explanation: parsed.explanation,
    notes: [...notes, ...parsed.notes],
    graphql: buildGraphQL(filter),
    source: "rules",
  };
}
