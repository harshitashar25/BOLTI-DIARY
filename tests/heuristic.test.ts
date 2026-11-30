import { describe, it, expect } from "vitest";
import { heuristicExtract } from "@/lib/core/heuristic";
import { crossCheck } from "@/lib/core/crosscheck";
import { canon } from "@/lib/core/evidence";
import clipA from "../public/demo/clipA.json";
import clipB from "../public/demo/clipB.json";

describe("heuristic", () => {
  it("'saans tez nahi hai' → false, 'saans tez hai' → true", () => {
    expect(heuristicExtract("baby ki saans tez nahi hai", "HBNC").fast_breathing.value).toBe(false);
    expect(heuristicExtract("baby ki saans tez hai", "HBNC").fast_breathing.value).toBe(true);
  });
  it("'chhaati nahi dhansti' → false", () => {
    expect(heuristicExtract("chhaati nahi dhansti", "HBNC").chest_indrawing.value).toBe(false);
  });
  it("negation does not leak across signs", () => {
    const r = heuristicExtract("jhatke aaye, peela nahi", "HBNC");
    expect(r.convulsions.value).toBe(true);
    expect(r.yellow_palms_soles.value).toBe(false);
    expect(heuristicExtract("jhatke aaye peela nahi", "HBNC").convulsions.value).toBe(true);
  });
  it("clip A matches the scripted extraction", () => {
    const r = heuristicExtract(clipA.transcriptRaw, "HBNC");
    for (const [id, f] of Object.entries(clipA.extraction.fields))
      expect([id, r[id].value]).toEqual([id, f.value]);
  });
  it("clip B (ANC)", () => {
    const r = heuristicExtract(clipB.transcriptRaw, "ANC");
    expect(r.bp_systolic.value).toBe(110);
    expect(r.bp_diastolic.value).toBe(80);
    expect(r.gestation_months.value).toBe(8);
    expect(r.weight_kg_mother.value).toBe(52);
    expect(r.severe_headache.value).toBe(false);
    expect(r.iron_folic_taking.value).toBe(true);
  });
  it("evidence is always a substring of the transcript", () => {
    for (const [t, type] of [
      [clipA.transcriptRaw, "HBNC"],
      [clipB.transcriptRaw, "ANC"],
    ] as const) {
      const r = heuristicExtract(t, type);
      for (const f of Object.values(r)) if (f.evidence) expect(t).toContain(f.evidence);
      for (const f of Object.values(r)) if (f.evidence) expect(canon(t)).toContain(canon(f.evidence));
    }
  });
  it("Devanagari transcript", () => {
    const r = heuristicExtract("बच्चे का वजन दो पॉइंट पांच किलो, साँस तेज़ है", "HBNC");
    expect(r.weight_kg.value).toBe(2.5);
    expect(r.fast_breathing.value).toBe(true);
  });
  it("hedging alone gives no temperature", () => {
    expect(heuristicExtract("shayad garam tha", "HBNC").temperature_c.value).toBeNull();
  });
});

describe("crosscheck", () => {
  it("heuristic true + LLM null → disagreement, no value mutated", () => {
    const llm = { convulsions: { value: null, confidence: 0, evidence: null } };
    const frozen = JSON.stringify(llm);
    const h = heuristicExtract("baby ko jhatke aaye the", "HBNC");
    const d = crossCheck(llm, h);
    expect(d).toEqual([{ fieldId: "convulsions", heuristicValue: true, llmValue: null, evidence: "jhatke" }]);
    expect(JSON.stringify(llm)).toBe(frozen);
  });
  it("agreement → none", () => {
    const h = heuristicExtract("jhatke nahi", "HBNC");
    expect(
      crossCheck({ convulsions: { value: false, confidence: 0.9, evidence: "jhatke nahi" } }, h),
    ).toEqual([]);
  });
});
