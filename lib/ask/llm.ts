import { KINDS, REGIONS, STATUSES, TIERS } from "@/lib/data/constants";

export type LlmProvider = "groq" | "gemini";

export const SYSTEM_PROMPT = `You convert questions about backup jobs into a JSON filter.
Return ONLY a JSON object with these optional keys:
- "status": array of ${JSON.stringify(STATUSES)}
- "region": array of ${JSON.stringify(REGIONS)}
- "kind": array of ${JSON.stringify(KINDS)}
- "tier": array of ${JSON.stringify(TIERS)}
- "sinceDays": integer 1..30 (how far back to look)
- "search": string, a workload name or job id fragment
Omit keys the question does not mention. If the question is not about backup jobs, return {}.
Example: "failed backups in Mumbai last 7 days" -> {"status":["FAILED"],"region":["MUMBAI"],"sinceDays":7}`;

export function detectProvider(env: Record<string, string | undefined> = process.env): LlmProvider | null {
  if (env.GROQ_API_KEY) return "groq";
  if (env.GEMINI_API_KEY) return "gemini";
  return null;
}

/** Returns the model's raw JSON (unvalidated). Throws on network, timeout or non-JSON output. */
export async function askLlm(provider: LlmProvider, question: string, env: Record<string, string | undefined> = process.env): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    let text: string | undefined;
    if (provider === "groq") {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: JSON.stringify({
          model: env.GROQ_MODEL ?? "llama-3.3-70b-versatile",
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: question },
          ],
        }),
      });
      if (!res.ok) throw new Error(`groq ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      text = data.choices?.[0]?.message?.content;
    } else {
      const model = env.GEMINI_MODEL ?? "gemini-2.0-flash";
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: ctrl.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY ?? "" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: question }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
      });
      if (!res.ok) throw new Error(`gemini ${res.status}`);
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    }
    if (!text) throw new Error("empty model response");
    return JSON.parse(text) as unknown;
  } finally {
    clearTimeout(timer);
  }
}
