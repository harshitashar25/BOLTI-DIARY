import { describe, it, expect } from "vitest";
import { buildFollowupQueue } from "@/lib/core/followups";
import { runTranscript, applyFollowupAnswer } from "@/lib/core/pipeline";
import { buildSeed } from "@/lib/core/seedData";
import { validateRecord } from "@/lib/core/validate";
import { rec } from "./helpers";

const seed = buildSeed("2026-11-30");
const ctx = { beneficiaries: seed.beneficiaries, today: "2026-11-30", extractor: "heuristic" as const };

describe("followups", () => {
  it("cap of 3 and HBNC order", () => {
    const f = validateRecord(
      rec({
        temperature_c: null,
        feeding_status: null,
        fast_breathing: null,
        weight_kg: null,
        convulsions: null,
      }),
      "HBNC",
    );
    const q = buildFollowupQueue(f, "HBNC", [], [], 0);
    expect(q.map((x) => x.questionId)).toEqual(["q_temp", "q_feeding", "q_breathing"]);
    expect(buildFollowupQueue(f, "HBNC", [], [], 2)).toHaveLength(1);
    expect(buildFollowupQueue(f, "HBNC", [], [], 3)).toHaveLength(0);
  });
  it("q_unit and disagreements come first", () => {
    const f = validateRecord(rec({ temperature_c: 100, feeding_status: null }), "HBNC");
    f.temperature_c.evidence = "100 degree";
    const v = validateRecord(f, "HBNC");
    const q = buildFollowupQueue(
      v,
      "HBNC",
      [{ fieldId: "convulsions", heuristicValue: true, llmValue: null, evidence: "jhatke" }],
      [],
      0,
    );
    expect(q.map((x) => x.questionId)).toEqual(["q_unit", "q_sweep", "q_feeding"]);
  });
  it("ANC order", () => {
    const f = validateRecord(
      rec(
        {
          bp_systolic: null,
          bp_diastolic: null,
          gestation_months: null,
          severe_headache: null,
          blurred_vision: null,
          vaginal_bleeding: null,
          swelling_face_hands: null,
        },
        null,
      ),
      "ANC",
    );
    expect(buildFollowupQueue(f, "ANC", [], [], 0).map((x) => x.questionId)).toEqual([
      "q_bp",
      "q_months",
      "q_headache",
    ]);
    expect(
      buildFollowupQueue(f, "ANC", [], ["q_bp", "q_months", "q_headache"], 0).map((x) => x.questionId),
    ).toEqual(["q_bleeding", "q_swelling"]);
  });
  const short =
    "Ward 3 wali Sunita ke ghar gayi, baby saat din ka hai, wajan do point teen kilo, doodh theek pee raha hai.";
  it("sweep 'nahi' sets the five sweep fields false", () => {
    let s = runTranscript(short, ctx);
    s = applyFollowupAnswer(s, "q_sweep", "nahi");
    for (const id of [
      "chest_indrawing",
      "convulsions",
      "lethargy_or_limp",
      "yellow_palms_soles",
      "umbilical_pus_redness",
    ]) {
      expect(s.fields[id].value).toBe(false);
      expect(s.fields[id].source).toBe("followup");
    }
  });
  it("sweep 'jhatke aaye the' sets only convulsions", () => {
    let s = runTranscript(short, ctx);
    s = applyFollowupAnswer(s, "q_sweep", "jhatke aaye the");
    expect(s.fields.convulsions.value).toBe(true);
    expect(s.fields.yellow_palms_soles.value).toBeNull();
    expect(s.hits.map((h) => h.ruleId)).toContain("HBNC-N05-CONV");
  });
  it("sweep 'haan' sets nothing and asks for chips", () => {
    let s = runTranscript(short, ctx);
    s = applyFollowupAnswer(s, "q_sweep", "haan");
    expect(s.fields.convulsions.value).toBeNull();
    expect(s.chipsNeeded).toBe(true);
  });
  it("q_unit 'fahrenheit' converts to 37.8 and N01 fires", () => {
    let s = runTranscript(short + " taapmaan sau degree tha", ctx);
    expect(s.fields.temperature_c.value).toBe(100);
    expect(s.fields.temperature_c.flags).toContain("maybe_fahrenheit");
    expect(s.followupQueue[0].questionId).toBe("q_unit");
    s = applyFollowupAnswer(s, "q_unit", "fahrenheit");
    expect(s.fields.temperature_c.value).toBe(37.8);
    expect(s.editLog[0]).toMatchObject({ fieldId: "temperature_c", from: 100, to: 37.8 });
    expect(s.hits.map((h) => h.ruleId)).toContain("HBNC-N01-FEVER");
  });
  it("numeric answer saadhe saintees", () => {
    let s = runTranscript(short, ctx);
    s = applyFollowupAnswer(s, "q_temp", "saadhe saintees");
    expect(s.fields.temperature_c).toMatchObject({ value: 37.5, source: "followup", questionId: "q_temp" });
  });
});
