// Reads process.env at REQUEST time (never at module load) so `docker compose up`
// with no keys works and keys added later are picked up after restart.
export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  authHeader: "authorization" | "api-subscription-key";
  provider: "custom" | "sarvam";
}

function v(name: string): string {
  const x = process.env[name];
  return typeof x === "string" ? x.trim() : "";
}

export function getEnv() {
  const sarvamKey = v("SARVAM_API_KEY");
  const groqKey = v("GROQ_API_KEY");
  const openaiKey = v("OPENAI_API_KEY");
  const timeout = Number(v("STT_TIMEOUT_MS") || "15000");
  return {
    sarvamKey,
    sttModel: v("SARVAM_STT_MODEL") || "saaras:v4",
    sttMode: v("SARVAM_STT_MODE") || "translit",
    ttsModel: v("SARVAM_TTS_MODEL") || "bulbul:v3",
    sttTimeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : 15000,
    groqKey,
    openaiKey,
    llm: getLlmConfig(),
  };
}

export function getLlmConfig(): LlmConfig | null {
  const key = v("LLM_API_KEY");
  const base = v("LLM_BASE_URL");
  if (key && base) {
    return {
      apiKey: key,
      baseUrl: base.replace(/\/+$/, ""),
      model: v("LLM_MODEL") || "gpt-4o-mini",
      authHeader: "authorization",
      provider: "custom",
    };
  }
  const sarvam = v("SARVAM_API_KEY");
  if (sarvam) {
    return {
      apiKey: sarvam,
      baseUrl: "https://api.sarvam.ai/v1",
      model: "sarvam-105b",
      authHeader: "api-subscription-key",
      provider: "sarvam",
    };
  }
  return null;
}

export function keyStatus() {
  const e = getEnv();
  return { sarvam: !!e.sarvamKey, llm: !!e.llm, whisper: !!(e.groqKey || e.openaiKey) };
}
