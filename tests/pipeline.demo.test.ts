import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { runTranscript, applyFollowupAnswer, type VisitState } from "@/lib/core/pipeline";
import { buildSeed } from "@/lib/core/seedData";
import { qualityGate } from "@/lib/audio/quality";
import type { DemoClip } from "@/lib/core/demoClip";
import { DEMO_CLIP_IDS } from "@/lib/core/demoClip";

const today = "2026-11-30";
const seed = buildSeed(today);

function load(id: string): DemoClip {
  return JSON.parse(fs.readFileSync(path.join(__dirname, "../public/demo", `${id}.json`), "utf8"));
}

/** Same steps the client demo runner takes. */
function play(clip: DemoClip) {
  const gate = qualityGate(clip.audioMetrics, clip.transcriptRaw);
  if (!gate.ok)
    return {
      gate,
      state: null as VisitState | null,
      asked: [] as string[],
      ambiguity: [] as string[],
      firstRed: [] as string[],
    };
  const base = {
    beneficiaries: seed.beneficiaries,
    today,
    extraction: clip.extraction.fields,
    extractor: "llm-result" as const,
    sttProvider: "demo",
  };
  let s = runTranscript(clip.transcriptRaw, base);
  const ambiguity = s.resolve.ambiguity.map((a) => a.beneficiaryId);
  if (!s.beneficiary && clip.disambiguation)
    s = runTranscript(clip.transcriptRaw, {
      ...base,
      beneficiaryId: clip.disambiguation.autoPickBeneficiaryId,
    });
  const asked: string[] = [];
  const answers = [...clip.followups];
  while (s.followupQueue.length && answers.length) {
    const q = s.followupQueue[0];
    asked.push(q.questionId);
    s = applyFollowupAnswer(s, q.questionId, answers.shift()!.answerTranscript);
  }
  return { gate, state: s, asked, ambiguity };
}

describe("pipeline.demo", () => {
  for (const id of DEMO_CLIP_IDS) {
    it(`${id} produces its expected outcome`, () => {
      const clip = load(id);
      expect(clip.source).toBeTruthy();
      const r = play(clip);
      const e = clip.expected;
      if (e.qualityGate === "fail") {
        expect(r.gate.ok).toBe(false);
        return;
      }
      const s = r.state!;
      expect(s.flags.filter((f) => !f.startsWith("followup_unclear"))).toEqual([]);
      if (e.ambiguity) expect(r.ambiguity.sort()).toEqual([...e.ambiguity].sort());
      expect(s.followupCount).toBe(e.followupCount);
      if (e.followupOrder) expect(r.asked).toEqual(e.followupOrder);
      expect(s.hits.filter((h) => h.severity === "red").map((h) => h.ruleId)).toEqual(e.red);
      expect(s.hits.filter((h) => h.severity === "amber").map((h) => h.ruleId)).toEqual(e.amber);
      for (const [k, v] of Object.entries(e.fieldValues ?? {}))
        expect([k, s.fields[k].value]).toEqual([k, v]);
      expect(s.followupQueue).toEqual([]);
      expect(s.readbackText.length).toBeLessThanOrEqual(120);
    });
  }
  it("clip A is deterministic across 10 runs", () => {
    const a = JSON.stringify(play(load("clipA")).state);
    for (let i = 0; i < 9; i++) expect(JSON.stringify(play(load("clipA")).state)).toBe(a);
  });
  it("clip A heuristic path gives the same alerts", () => {
    const clip = load("clipA");
    let s = runTranscript(clip.transcriptRaw, {
      beneficiaries: seed.beneficiaries,
      today,
      extractor: "heuristic",
    });
    s = applyFollowupAnswer(s, s.followupQueue[0].questionId, "saadhe saintees");
    expect(s.hits.map((h) => h.ruleId)).toEqual(["HBNC-N08-COMBO", "HBNC-N01-FEVER", "HBNC-N09-LBW-WATCH"]);
  });
});
