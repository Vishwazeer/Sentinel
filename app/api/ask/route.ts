import { z } from "zod";
import { answer } from "@/lib/ask/answer";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ query: z.string().trim().min(1).max(300) });

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "Send a JSON body like {\"query\": \"failed backups in Mumbai\"}." }, { status: 400 });
  }
  const body = bodySchema.safeParse(json);
  if (!body.success) {
    return Response.json({ error: "Type a question between 1 and 300 characters." }, { status: 400 });
  }
  const result = await answer(body.data.query);
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
