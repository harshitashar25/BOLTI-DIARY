// Cross-check the (post-evidence) LLM values against the heuristic. Never mutates values.
import type { Disagreement, ExtractedFields } from "./types";
import { DANGER_SIGNS } from "./schemas";

export function crossCheck(llm: ExtractedFields, heuristic: ExtractedFields): Disagreement[] {
  const out: Disagreement[] = [];
  for (const id of DANGER_SIGNS) {
    const h = heuristic[id];
    const l = llm[id];
    if (h && h.value === true && (!l || l.value !== true)) {
      out.push({ fieldId: id, heuristicValue: true, llmValue: l ? l.value : null, evidence: h.evidence });
    }
  }
  return out;
}
