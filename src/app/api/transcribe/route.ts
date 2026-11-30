import { NextResponse } from "next/server";
import { getEnv } from "@/lib/server/env";
import { apiError, logRequest, UpstreamError } from "@/lib/server/errors";
import { guard } from "@/lib/server/guard";
import { sarvamTranscribe } from "@/lib/server/providers/sarvam";
import { whisperTranscribe } from "@/lib/server/providers/whisper";
import { wavDurationSec } from "@/lib/audio/wav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const ROUTE = "transcribe";

export async function POST(req: Request) {
  const t0 = Date.now();
  const limited = guard(ROUTE, req);
  if (limited) return limited;
  const env = getEnv();
  const allowOverseas = req.headers.get("x-allow-overseas") === "1";
  const canWhisper = allowOverseas && !!(env.groqKey || env.openaiKey);
  if (!env.sarvamKey && !canWhisper) {
    logRequest(ROUTE, 503, t0);
    return apiError("key_not_set", 503);
  }
  let audio: File | null = null;
  try {
    const fd = await req.formData();
    const f = fd.get("audio");
    audio = f instanceof File ? f : null;
  } catch {
    audio = null;
  }
  if (!audio || audio.size < 100 || audio.size > MAX_BYTES) return apiError("bad_audio", 400);
  const durationSec = Math.round(wavDurationSec(audio.size) * 10) / 10;
  if (durationSec > 30.5) return apiError("bad_audio", 400);

  let lastErr: UpstreamError["code"] = "upstream_error";
  if (env.sarvamKey) {
    try {
      const transcript = await sarvamTranscribe(audio, {
        apiKey: env.sarvamKey,
        model: env.sttModel,
        mode: env.sttMode,
        timeoutMs: env.sttTimeoutMs,
      });
      logRequest(ROUTE, 200, t0, "sarvam");
      return NextResponse.json({ transcript, provider: "sarvam", durationSec });
    } catch (e) {
      lastErr = e instanceof UpstreamError ? e.code : "upstream_error";
    }
  }
  if (canWhisper) {
    try {
      const transcript = await whisperTranscribe(audio, {
        groqKey: env.groqKey,
        openaiKey: env.openaiKey,
        timeoutMs: env.sttTimeoutMs,
      });
      logRequest(ROUTE, 200, t0, "whisper-fallback");
      return NextResponse.json({ transcript, provider: "whisper-fallback", durationSec });
    } catch (e) {
      lastErr = e instanceof UpstreamError ? e.code : "upstream_error";
    }
  }
  const status = lastErr === "timeout" ? 504 : 502;
  logRequest(ROUTE, status, t0);
  return apiError(lastErr === "timeout" ? "timeout" : "upstream_error", status);
}
