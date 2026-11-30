import { z } from "zod";
import { getEnv } from "@/lib/server/env";
import { apiError, logRequest } from "@/lib/server/errors";
import { guard } from "@/lib/server/guard";
import { sarvamTts } from "@/lib/server/providers/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ROUTE = "tts";

export async function POST(req: Request) {
  const t0 = Date.now();
  const limited = guard(ROUTE, req);
  if (limited) return limited;
  let text: string;
  try {
    text = z.object({ text: z.string().min(1) }).parse(await req.json()).text;
  } catch {
    return apiError("bad_request", 400);
  }
  if (text.length > 120) return apiError("too_long", 413);
  const env = getEnv();
  if (!env.sarvamKey) {
    logRequest(ROUTE, 503, t0);
    return apiError("key_not_set", 503);
  }
  try {
    const bytes = await sarvamTts(text, { apiKey: env.sarvamKey, model: env.ttsModel });
    logRequest(ROUTE, 200, t0, "sarvam");
    return new Response(new Blob([bytes as unknown as ArrayBuffer]), {
      status: 200,
      headers: { "content-type": "audio/wav", "cache-control": "no-store" },
    });
  } catch {
    logRequest(ROUTE, 502, t0, "sarvam");
    return apiError("upstream_error", 502);
  }
}
