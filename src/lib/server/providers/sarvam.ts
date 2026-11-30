// Sarvam adapter: STT + TTS. All request/response field names live here.
import { UpstreamError } from "../errors";

const STT_URL = "https://api.sarvam.ai/speech-to-text";
const TTS_URL = "https://api.sarvam.ai/text-to-speech";

async function withTimeout<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fn(ctrl.signal);
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    if ((e as Error).name === "AbortError") throw new UpstreamError("timeout");
    throw new UpstreamError("upstream_error");
  } finally {
    clearTimeout(t);
  }
}

export async function sarvamTranscribe(
  wav: Blob,
  opts: { apiKey: string; model: string; mode: string; timeoutMs: number },
): Promise<string> {
  const attempt = () =>
    withTimeout(opts.timeoutMs, async (signal) => {
      const fd = new FormData();
      fd.append("file", wav, "audio.wav");
      fd.append("model", opts.model);
      fd.append("mode", opts.mode);
      const r = await fetch(STT_URL, {
        method: "POST",
        headers: { "api-subscription-key": opts.apiKey },
        body: fd,
        signal,
      });
      if (!r.ok) throw new UpstreamError("upstream_error");
      const j = (await r.json()) as { transcript?: string };
      if (typeof j.transcript !== "string") throw new UpstreamError("upstream_error");
      return j.transcript;
    });
  try {
    return await attempt();
  } catch {
    await new Promise((r) => setTimeout(r, 500));
    return attempt(); // one retry
  }
}

export async function sarvamTts(
  text: string,
  opts: { apiKey: string; model: string; timeoutMs?: number },
): Promise<Uint8Array> {
  return withTimeout(opts.timeoutMs ?? 15000, async (signal) => {
    const r = await fetch(TTS_URL, {
      method: "POST",
      headers: { "api-subscription-key": opts.apiKey, "content-type": "application/json" },
      body: JSON.stringify({ text, target_language_code: "hi-IN", model: opts.model }),
      signal,
    });
    if (!r.ok) throw new UpstreamError("upstream_error");
    const j = (await r.json()) as { audios?: string[]; audio?: string };
    const b64 = j.audios?.[0] ?? j.audio;
    if (!b64) throw new UpstreamError("upstream_error");
    return new Uint8Array(Buffer.from(b64, "base64"));
  });
}
