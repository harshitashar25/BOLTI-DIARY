import { describe, it, expect } from "vitest";
import { checkEvidence } from "@/lib/core/evidence";
import { normaliseTranscript } from "@/lib/core/normalise";
import clipA from "../public/demo/clipA.json";
import clipB from "../public/demo/clipB.json";

const A = clipA.transcriptRaw;
const run = (
  raw: string,
  id: string,
  value: unknown,
  evidence: string | null,
  type: "HBNC" | "ANC" = "HBNC",
) =>
  checkEvidence(
    { [id]: { value: value as never, confidence: 0.9, evidence } },
    raw,
    normaliseTranscript(raw),
    type,
  );

describe("evidence", () => {
  it("clip A weight passes", () => {
    const r = run(A, "weight_kg", 2.3, "do point teen kilo");
    expect(r.fields.weight_kg.value).toBe(2.3);
    expect(r.flags).toEqual([]);
  });
  it("fabricated evidence is nulled", () => {
    const r = run(A, "temperature_c", 39, "bukhaar 39 degree tha");
    expect(r.fields.temperature_c.value).toBeNull();
    expect(r.flags).toContain("evidence_mismatch:temperature_c");
  });
  it("number not in evidence is nulled", () => {
    const r = run(A, "weight_kg", 2.8, "do point teen kilo");
    expect(r.fields.weight_kg.value).toBeNull();
    expect(r.flags).toContain("numeric_not_in_evidence:weight_kg");
  });
  it("'bukhaar nahi hai' with true is nulled", () => {
    const raw = "baby ko bukhaar nahi hai, jhatke nahi";
    const r = run(raw, "convulsions", true, "jhatke nahi");
    expect(r.fields.convulsions.value).toBeNull();
    expect(r.flags).toContain("polarity_mismatch:convulsions");
    const r2 = run(raw, "body_warm_to_touch", true, "bukhaar nahi hai");
    expect(r2.fields.body_warm_to_touch.value).toBeNull();
  });
  it("'sir dard nahi' with false passes", () => {
    const r = run(clipB.transcriptRaw, "severe_headache", false, "sir dard nahi", "ANC");
    expect(r.fields.severe_headache.value).toBe(false);
  });
  it("'thoda garam lag raha tha' with false is nulled", () => {
    const r = run(A, "body_warm_to_touch", false, "thoda garam lag raha tha");
    expect(r.fields.body_warm_to_touch.value).toBeNull();
    expect(r.flags).toContain("polarity_mismatch:body_warm_to_touch");
  });
  it("'theek hai na' is not a negation", () => {
    const raw = "doodh theek pee raha hai na";
    const r = run(raw, "feeding_status", "feeding_well", "doodh theek pee raha hai na");
    expect(r.fields.feeding_status.value).toBe("feeding_well");
  });
  it("clip B diastolic 'assi' = 80 passes", () => {
    const r = run(clipB.transcriptRaw, "bp_diastolic", 80, "assi", "ANC");
    expect(r.fields.bp_diastolic.value).toBe(80);
    const s = run(clipB.transcriptRaw, "bp_systolic", 110, "ek sau dus", "ANC");
    expect(s.fields.bp_systolic.value).toBe(110);
  });
  it("not_feeding requires a negation", () => {
    const raw = "doodh theek pee raha hai";
    const r = run(raw, "feeding_status", "not_feeding", "doodh theek pee raha hai");
    expect(r.fields.feeding_status.value).toBeNull();
  });
});
