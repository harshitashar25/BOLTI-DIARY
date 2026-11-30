// Offline eval. Default: heuristic extractor. EVAL_LLM=1: the /api/extract logic (needs LLM or SARVAM key).
import fs from "node:fs";
import path from "node:path";
import { runTranscript } from "../src/lib/core/pipeline";
import { buildSeed } from "../src/lib/core/seedData";
import { detectVisitType } from "../src/lib/core/visitType";
import { normaliseTranscript } from "../src/lib/core/normalise";
import { spokenFields } from "../src/lib/core/schemas";
import type { ExtractedFields, VisitType } from "../src/lib/core/types";
import { getLlmConfig } from "../src/lib/server/env";
import { extractWithLlm } from "../src/lib/server/providers/llm";

interface Case {
  id: string;
  tag: string;
  transcript: string;
  visitType?: VisitType;
  beneficiaryId?: string;
  expected: { fields: Record<string, unknown>; red: string[] };
}

const today = "2026-11-30";
const seed = buildSeed(today);
const cases: Case[] = fs
  .readFileSync(path.join(__dirname, "cases.jsonl"), "utf8")
  .split("\n")
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l));

async function runMode(mode: "heuristic" | "llm") {
  const cfg = getLlmConfig();
  if (mode === "llm" && !cfg) {
    console.log(
      "EVAL_LLM=1 but no LLM key set (LLM_API_KEY+LLM_BASE_URL or SARVAM_API_KEY). Skipping LLM row.",
    );
    return null;
  }
  let fieldTotal = 0;
  let fieldOk = 0;
  let redExpected = 0;
  let redFound = 0;
  let redFired = 0;
  let redCorrect = 0;
  let unsafeMiss = 0;
  const failing: string[] = [];
  for (const c of cases) {
    let extraction: ExtractedFields | null = null;
    if (mode === "llm") {
      const t = c.visitType ?? detectVisitType(normaliseTranscript(c.transcript)) ?? "HBNC";
      try {
        extraction = (await extractWithLlm(cfg!, c.transcript, spokenFields(t))) as ExtractedFields;
      } catch {
        extraction = null;
      }
    }
    const s = runTranscript(c.transcript, {
      beneficiaries: seed.beneficiaries,
      today,
      visitType: c.visitType,
      beneficiaryId: c.beneficiaryId,
      extraction,
      extractor: extraction ? "llm-result" : "heuristic",
    });
    let caseOk = true;
    for (const [id, want] of Object.entries(c.expected.fields)) {
      fieldTotal++;
      const got = s.fields[id]?.value ?? null;
      const eq =
        typeof want === "number" && typeof got === "number" ? Math.abs(want - got) < 0.001 : got === want;
      if (eq) fieldOk++;
      else caseOk = false;
    }
    const red = s.hits.filter((h) => h.severity === "red").map((h) => h.ruleId);
    redExpected += c.expected.red.length;
    redFound += c.expected.red.filter((r) => red.includes(r)).length;
    redFired += red.length;
    redCorrect += red.filter((r) => c.expected.red.includes(r)).length;
    if (c.expected.red.length && !red.length) unsafeMiss++;
    if ([...c.expected.red].sort().join() !== [...red].sort().join()) caseOk = false;
    if (!caseOk) failing.push(c.id);
  }
  return {
    mode,
    cases: cases.length,
    fieldAccuracy: fieldOk / fieldTotal,
    redRecall: redExpected ? redFound / redExpected : 1,
    redPrecision: redFired ? redCorrect / redFired : 1,
    unsafeMiss,
    failing,
  };
}

(async () => {
  const rows = [await runMode("heuristic")];
  if (process.env.EVAL_LLM === "1") rows.push(await runMode("llm"));
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  console.log(
    "| extractor | cases | fieldAccuracy | redRecall | redPrecision | unsafeMiss | failing cases |",
  );
  console.log("|---|---|---|---|---|---|---|");
  for (const r of rows) {
    if (!r) continue;
    console.log(
      `| ${r.mode} | ${r.cases} | ${pct(r.fieldAccuracy)} | ${pct(r.redRecall)} | ${pct(r.redPrecision)} | ${r.unsafeMiss} | ${r.failing.join(", ") || "none"} |`,
    );
  }
})();
