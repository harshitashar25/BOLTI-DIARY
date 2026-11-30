// OpenAI-compatible chat completion for extraction. Tolerant JSON parsing + zod validation.
import { z } from "zod";
import type { LlmConfig } from "../env";
import { UpstreamError } from "../errors";
import { EXTRACT_SYSTEM_PROMPT, buildUserMessage, type SpokenFieldDef } from "../extractPrompt";

export type ExtractedOut = Record<string, { value: unknown; confidence: number; evidence: string | null }>;

/** Strip <think>…</think> and code fences, return the first balanced {...}. */
export function firstJsonObject(text: string): string | null {
  let s = text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "");
  const start = s.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        s = s.slice(start, i + 1);
        return s;
      }
    }
  }
  return null;
}

const FieldOut = z.object({
  value: z.union([z.number(), z.string(), z.boolean(), z.null()]).optional().default(null),
  confidence: z.coerce.number().optional().default(0),
  evidence: z.union([z.string(), z.null()]).optional().default(null),
});
const Out = z.object({ fields: z.record(z.string(), z.unknown()) });

/** Validate + sanitise model output against the requested field defs. Throws on structural failure. */
export function sanitiseExtraction(raw: string, defs: SpokenFieldDef[]): ExtractedOut {
  const js = firstJsonObject(raw);
  if (!js) throw new Error("no JSON object found");
  const parsed = Out.parse(JSON.parse(js));
  const out: ExtractedOut = {};
  for (const d of defs) {
    const r = FieldOut.safeParse(parsed.fields[d.id] ?? {});
    let value: unknown = r.success ? r.data.value : null;
    const conf = r.success ? Math.min(1, Math.max(0, Number(r.data.confidence) || 0)) : 0;
    const evidence = r.success ? r.data.evidence : null;
    if (value !== null) {
      if (d.type === "number") {
        const n = typeof value === "number" ? value : Number(value);
        value = Number.isFinite(n) ? n : null;
      } else if (d.type === "boolean") {
        value =
          typeof value === "boolean" ? value : value === "true" ? true : value === "false" ? false : null;
      } else if (d.type === "enum") {
        value = d.enum?.includes(String(value)) ? String(value) : null;
      } else value = String(value);
    }
    out[d.id] = { value, confidence: value === null ? 0 : conf, evidence: value === null ? null : evidence };
  }
  return out; // unknown fields dropped
}

async function chat(
  cfg: LlmConfig,
  messages: { role: string; content: string }[],
  timeoutMs: number,
): Promise<string> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cfg.authHeader === "authorization") headers.authorization = `Bearer ${cfg.apiKey}`;
  else headers["api-subscription-key"] = cfg.apiKey;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages,
      }),
    });
    if (!res.ok) throw new UpstreamError("upstream_error");
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return j.choices?.[0]?.message?.content ?? "";
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    if ((e as Error).name === "AbortError") throw new UpstreamError("timeout");
    throw new UpstreamError("upstream_error");
  } finally {
    clearTimeout(timer);
  }
}

export async function extractWithLlm(
  cfg: LlmConfig,
  transcript: string,
  defs: SpokenFieldDef[],
  timeoutMs = 30000,
): Promise<ExtractedOut> {
  const messages = [
    { role: "system", content: EXTRACT_SYSTEM_PROMPT },
    { role: "user", content: buildUserMessage(defs, transcript) },
  ];
  const first = await chat(cfg, messages, timeoutMs);
  try {
    const out = sanitiseExtraction(first, defs);
    // The model occasionally returns every field empty for a transcript that clearly has content.
    // Retry once; if it is still empty, accept it (cross-check and follow-ups still protect the record).
    if (Object.values(out).every((f) => f.value === null) && transcript.trim().split(/\s+/).length >= 5) {
      try {
        return sanitiseExtraction(await chat(cfg, messages, timeoutMs), defs);
      } catch {
        return out;
      }
    }
    return out;
  } catch (err) {
    const retry = await chat(
      cfg,
      [
        ...messages,
        { role: "assistant", content: first.slice(0, 4000) },
        {
          role: "user",
          content: `Your output was invalid: ${String((err as Error).message).slice(0, 300)}. Return ONLY the JSON object.`,
        },
      ],
      timeoutMs,
    );
    try {
      return sanitiseExtraction(retry, defs);
    } catch {
      throw new UpstreamError("invalid_output");
    }
  }
}
