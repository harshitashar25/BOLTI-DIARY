import { describe, it, expect } from "vitest";
import { evaluateRules } from "@/lib/core/rules";
import { rec, ok } from "./helpers";

const ids = (r: ReturnType<typeof evaluateRules>) => r.hits.map((h) => h.ruleId);
const H = (o: Record<string, unknown>, bw: number | null = 3.0) => evaluateRules(rec(o as never, bw), "HBNC");
const A = (o: Record<string, unknown>) => evaluateRules(rec(o as never, null), "ANC");

describe("rules", () => {
  it("fever boundaries 37.5/37.4 and 35.5/35.6", () => {
    expect(ids(H({ temperature_c: 37.5 }))).toContain("HBNC-N01-FEVER");
    expect(ids(H({ temperature_c: 37.4 }))).not.toContain("HBNC-N01-FEVER");
    expect(ids(H({ temperature_c: 35.5 }))).toContain("HBNC-N01-FEVER");
    expect(ids(H({ temperature_c: 35.6 }))).not.toContain("HBNC-N01-FEVER");
  });
  it("weight 2.0 / 1.99", () => {
    expect(ids(H({ weight_kg: 1.99 }))).toContain("HBNC-N02-LOWWT");
    expect(ids(H({ weight_kg: 2.0 }))).not.toContain("HBNC-N02-LOWWT");
  });
  it("birth weight 2.5 / 2.49 (N09 amber, N08 combo)", () => {
    expect(ids(H({}, 2.49))).toContain("HBNC-N09-LBW-WATCH");
    expect(ids(H({}, 2.5))).not.toContain("HBNC-N09-LBW-WATCH");
    expect(ids(H({ temperature_c: 37.5 }, 2.49))).toContain("HBNC-N08-COMBO");
    expect(ids(H({ temperature_c: 37.5 }, 2.5))).not.toContain("HBNC-N08-COMBO");
  });
  it("each HBNC sign fires and doesn't", () => {
    const signs: [string, unknown, string][] = [
      ["feeding_status", "not_feeding", "HBNC-N03-NOFEED"],
      ["fast_breathing", true, "HBNC-N04-FASTBR"],
      ["convulsions", true, "HBNC-N05-CONV"],
      ["yellow_palms_soles", true, "HBNC-N06-JAUNDICE"],
      ["umbilical_pus_redness", true, "HBNC-N07-CORD"],
      ["chest_indrawing", true, "HBNC-N10-CHEST"],
      ["lethargy_or_limp", true, "HBNC-N11-LETHARGY"],
      ["feeding_status", "poor", "HBNC-N12-POORFEED"],
    ];
    for (const [f, v, id] of signs) {
      expect(ids(H({ [f]: v }))).toContain(id);
      expect(ids(H({ [f]: f === "feeding_status" ? "feeding_well" : false }))).not.toContain(id);
    }
  });
  it("ANC rules and BP 140/90 vs 139/89", () => {
    expect(ids(A({ bp_systolic: 140, bp_diastolic: 80 }))).toContain("ANC-P04-BP");
    expect(ids(A({ bp_systolic: 120, bp_diastolic: 90 }))).toContain("ANC-P04-BP");
    expect(ids(A({ bp_systolic: 139, bp_diastolic: 89 }))).not.toContain("ANC-P04-BP");
    expect(ids(A({ severe_headache: true }))).toContain("ANC-P01-HEADACHE");
    expect(ids(A({ blurred_vision: true }))).toContain("ANC-P01-HEADACHE");
    expect(ids(A({ vaginal_bleeding: true }))).toContain("ANC-P02-BLEED");
    expect(ids(A({ swelling_face_hands: true }))).toContain("ANC-P03-SWELL");
    expect(ids(A({ fetal_movement: "reduced" }))).toContain("ANC-P05-FETAL");
    expect(ids(A({ fetal_movement: "absent" }))).toContain("ANC-P05-FETAL");
    expect(ids(A({ fetal_movement: "normal" }))).not.toContain("ANC-P05-FETAL");
  });
  it("null doesn't fire, goes to cannotCheck", () => {
    const r = H({ temperature_c: null, fast_breathing: null, convulsions: null });
    expect(r.hits.filter((h) => h.severity === "red")).toEqual([]);
    expect(r.cannotCheck).toEqual(expect.arrayContaining(["temperature_c", "fast_breathing", "convulsions"]));
  });
  it("cannotCheck only lists required + sweep fields", () => {
    const r = A({ fetal_movement: null, bp_systolic: null });
    expect(r.cannotCheck).toContain("bp_systolic");
    expect(r.cannotCheck).not.toContain("fetal_movement");
  });
  it("N08 sorts before N01, red before amber", () => {
    const r = H({ temperature_c: 37.5 }, 2.4);
    expect(ids(r)).toEqual(["HBNC-N08-COMBO", "HBNC-N01-FEVER", "HBNC-N09-LBW-WATCH"]);
  });
  it("acked suppression", () => {
    const r = evaluateRules(rec({ convulsions: true }), "HBNC", { acked: ["HBNC-N05-CONV"] });
    expect(ids(r)).not.toContain("HBNC-N05-CONV");
  });
  it("boolean exception at 0.7 vs 0.69", () => {
    const f = rec({});
    f.convulsions = ok(true, { confidence: 0.7, status: "needs_confirmation", flags: ["low_confidence"] });
    expect(ids(evaluateRules(f, "HBNC"))).toContain("HBNC-N05-CONV");
    f.convulsions = ok(true, { confidence: 0.69, status: "needs_confirmation" });
    const r = evaluateRules(f, "HBNC");
    expect(ids(r)).not.toContain("HBNC-N05-CONV");
    expect(r.cannotCheck).toContain("convulsions");
    f.convulsions = ok(true, { confidence: 0.9, status: "needs_confirmation", flags: ["contradiction"] });
    expect(ids(evaluateRules(f, "HBNC"))).not.toContain("HBNC-N05-CONV");
  });
  it("needs_confirmation numbers are not used", () => {
    const f = rec({});
    f.temperature_c = ok(100, { status: "needs_confirmation", flags: ["maybe_fahrenheit"] });
    const r = evaluateRules(f, "HBNC");
    expect(ids(r)).not.toContain("HBNC-N01-FEVER");
    expect(r.cannotCheck).toContain("temperature_c");
  });
});
