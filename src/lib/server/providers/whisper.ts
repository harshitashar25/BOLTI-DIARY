// Optional overseas Whisper fallback (Groq or OpenAI). Off unless the client opts in.
import { UpstreamError } from "../errors";

export async function whisperTranscribe(
  wav: Blob,
  opts: { groqKey?: string; openaiKey?: string; timeoutMs: number },
): Promise<string> {
  const useGroq = !!opts.groqKey;
  const url = useGroq
    ? "https://api.groq.com/openai/v1/audio/transcriptions"
    : "https://api.openai.com/v1/audio/transcriptions";
  const key = useGroq ? opts.groqKey! : opts.openaiKey!;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs);
  try {
    const fd = new FormData();
    fd.append("file", wav, "audio.wav");
    fd.append("model", useGroq ? "whisper-large-v3" : "whisper-1");
    fd.append("language", "hi");
    const r = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${key}` },
      body: fd,
      signal: ctrl.signal,
    });
    if (!r.ok) throw new UpstreamError("upstream_error");
    const j = (await r.json()) as { text?: string };
    return j.text ?? "";
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    if ((e as Error).name === "AbortError") throw new UpstreamError("timeout");
    throw new UpstreamError("upstream_error");
  } finally {
    clearTimeout(t);
  }
}
