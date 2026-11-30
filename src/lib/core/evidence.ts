// The core safety check: every non-null value must be backed by verbatim transcript words.
import type { ExtractedFields, VisitType } from "./types";
import { tokenize, hasNeg } from "./tokens";
import { numbersIn, parseBP, romaniseDevanagari } from "./numbers";
import { normaliseTranscript } from "./normalise";
import { fieldDef, BP_FIELDS } from "./schemas";

export function canon(s: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}./]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function contains(hay: string, needle: string): boolean {
  if (!needle) return false;
  return ` ${hay} `.includes(` ${needle} `) || hay.includes(needle);
}

export function evidenceExists(evidence: string, raw: string, norm: string): boolean {
  const e = canon(evidence);
  if (!e) return false;
  const cr = canon(raw);
  const cn = canon(norm);
  if (contains(cr, e) || contains(cn, e)) return true;
  const en = canon(normaliseTranscript(evidence));
  if (en && contains(cn, en)) return true;
  const er = canon(romaniseDevanagari(evidence));
  return !!er && contains(canon(romaniseDevanagari(raw)), er);
}

export interface EvidenceResult {
  fields: ExtractedFields;
  flags: string[];
}

const NULLED = { value: null, confidence: 0, evidence: null };

export function checkEvidence(
  fields: ExtractedFields,
  raw: string,
  norm: string,
  type: VisitType,
): EvidenceResult {
  const out: ExtractedFields = {};
  const flags: string[] = [];
  for (const [id, f] of Object.entries(fields)) {
    if (f.value === null || f.value === undefined) {
      out[id] = { value: null, confidence: 0, evidence: null };
      continue;
    }
    const def = fieldDef(type, id);
    const ev = typeof f.evidence === "string" ? f.evidence : "";
    if (!ev || !evidenceExists(ev, raw, norm)) {
      out[id] = { ...NULLED };
      flags.push(`evidence_mismatch:${id}`);
      continue;
    }
    if (def?.type === "number") {
      const v = Number(f.value);
      let ok = false;
      if (BP_FIELDS.has(id)) {
        const bp = parseBP(ev);
        if (bp) ok = Math.abs((id === "bp_systolic" ? bp[0] : bp[1]) - v) < 0.001;
      }
      if (!ok) ok = numbersIn(ev).some((n) => Math.abs(n - v) < 0.001);
      if (!ok) {
        out[id] = { ...NULLED };
        flags.push(`numeric_not_in_evidence:${id}`);
        continue;
      }
    }
    const toks = tokenize(romaniseDevanagari(ev));
    if (def?.type === "boolean") {
      const neg = hasNeg(toks);
      if ((f.value === true && neg) || (f.value === false && !neg)) {
        out[id] = { ...NULLED };
        flags.push(`polarity_mismatch:${id}`);
        continue;
      }
    }
    if (id === "feeding_status") {
      const neg = hasNeg(toks);
      const stanNahi = canon(ev).includes("stan nahi");
      if ((f.value === "not_feeding" && !(neg || stanNahi)) || (f.value === "feeding_well" && neg)) {
        out[id] = { ...NULLED };
        flags.push(`polarity_mismatch:${id}`);
        continue;
      }
    }
    out[id] = { value: f.value, confidence: f.confidence, evidence: ev };
  }
  return { fields: out, flags };
}
