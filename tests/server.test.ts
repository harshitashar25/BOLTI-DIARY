import { describe, it, expect, beforeEach } from "vitest";
import { rateLimit, _resetRateLimit } from "@/lib/server/ratelimit";
import { firstJsonObject, sanitiseExtraction } from "@/lib/server/providers/llm";
import { getLlmConfig } from "@/lib/server/env";

describe("ratelimit", () => {
  beforeEach(() => _resetRateLimit());
  it("41st request in a minute per IP is limited", () => {
    for (let i = 0; i < 40; i++) expect(rateLimit("t", "1.1.1.1", 1000)).toBeNull();
    expect(rateLimit("t", "1.1.1.1", 1000)).toBeGreaterThan(0);
    expect(rateLimit("t", "2.2.2.2", 1000)).toBeNull();
    expect(rateLimit("t", "1.1.1.1", 62000)).toBeNull();
  });
  it("global 120/min", () => {
    for (let i = 0; i < 120; i++) expect(rateLimit("g", `ip${i % 10}`, 0)).toBeNull();
    expect(rateLimit("g", "fresh", 0)).not.toBeNull();
  });
});

describe("llm parsing", () => {
  const defs = [
    { id: "weight_kg", labelEn: "Weight", type: "number" },
    { id: "feeding_status", labelEn: "Feeding", type: "enum", enum: ["feeding_well", "poor", "not_feeding"] },
    { id: "convulsions", labelEn: "Conv", type: "boolean" },
  ];
  it("strips <think> and fences, takes first balanced object", () => {
    const raw =
      '<think>{"x":1}</think>```json\n{"fields":{"weight_kg":{"value":"2.3","confidence":1.4,"evidence":"do point teen kilo"}}}\n``` trailing {}';
    expect(firstJsonObject(raw)).toContain('"fields"');
    const out = sanitiseExtraction(raw, defs);
    expect(out.weight_kg).toEqual({ value: 2.3, confidence: 1, evidence: "do point teen kilo" });
    expect(out.convulsions.value).toBeNull();
  });
  it("drops unknown fields and nulls invalid enums", () => {
    const out = sanitiseExtraction(
      '{"fields":{"hack":{"value":1},"feeding_status":{"value":"great","confidence":0.9,"evidence":"x"}}}',
      defs,
    );
    expect(Object.keys(out).sort()).toEqual(["convulsions", "feeding_status", "weight_kg"]);
    expect(out.feeding_status.value).toBeNull();
  });
  it("throws on no JSON", () => expect(() => sanitiseExtraction("sorry", defs)).toThrow());
});

describe("env", () => {
  it("LLM config resolution", () => {
    const saved = { ...process.env };
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_BASE_URL;
    delete process.env.SARVAM_API_KEY;
    expect(getLlmConfig()).toBeNull();
    process.env.SARVAM_API_KEY = "x";
    expect(getLlmConfig()).toMatchObject({
      baseUrl: "https://api.sarvam.ai/v1",
      model: "sarvam-105b",
      authHeader: "api-subscription-key",
    });
    process.env.LLM_API_KEY = "k";
    process.env.LLM_BASE_URL = "https://example.invalid/v1/";
    process.env.LLM_MODEL = "m";
    expect(getLlmConfig()).toMatchObject({
      baseUrl: "https://example.invalid/v1",
      model: "m",
      authHeader: "authorization",
    });
    process.env = saved;
  });
});
