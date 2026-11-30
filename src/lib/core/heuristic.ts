// Keyless rule-based extractor. Also used by the cross-check and the eval.
// Evidence is always a verbatim substring of the text it ran on.
import type { ExtractedFields, FieldValue, VisitType } from "./types";
import { tokenizeWithOffsets, isNeg, type Tok } from "./tokens";
import { parseRunAt, romaniseDevanagari, parseBP } from "./numbers";
import { spokenFields } from "./schemas";

export const HEURISTIC_CONFIDENCE = 0.75;

const DEVANAGARI = /[ऀ-ॿ]/;

/** The text the heuristic runs on: raw if romanised, else the Devanagari→roman mapped text. */
export function heuristicSource(raw: string): string {
  return DEVANAGARI.test(raw) ? romaniseDevanagari(raw) : raw;
}

type Alt = string; // exact token, or "prefix*"
type Pattern = Alt[][]; // sequence of alternative-sets

function tokMatch(t: string, alts: Alt[]): boolean {
  for (const a of alts) {
    if (a.endsWith("*") ? t.startsWith(a.slice(0, -1)) : t === a) return true;
  }
  return false;
}

interface SpanMatch {
  start: number; // token index
  end: number; // exclusive
}

/** Find all matches of a pattern; elements may be separated by up to maxGap tokens. */
function findPattern(toks: Tok[], pat: Pattern, maxGap: number): SpanMatch[] {
  const out: SpanMatch[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (!tokMatch(toks[i].text, pat[0])) continue;
    let pos = i;
    let ok = true;
    for (let p = 1; p < pat.length; p++) {
      let found = -1;
      for (let g = pos + 1; g <= Math.min(toks.length - 1, pos + 1 + maxGap); g++) {
        if (tokMatch(toks[g].text, pat[p])) {
          found = g;
          break;
        }
      }
      if (found < 0) {
        ok = false;
        break;
      }
      pos = found;
    }
    if (ok) out.push({ start: i, end: pos + 1 });
  }
  return out;
}

interface SignSpec {
  id: string;
  patterns: Pattern[];
  maxGap: number;
}

const HBNC_SIGNS: SignSpec[] = [
  {
    id: "fast_breathing",
    patterns: [
      [
        ["saans", "sans", "saas", "sas", "saans*"],
        ["tez", "tezz", "tej", "teji", "jaldi"],
      ],
      [
        ["tez", "tej"],
        ["saans", "sans", "saas"],
      ],
    ],
    maxGap: 1,
  },
  {
    id: "chest_indrawing",
    patterns: [
      [
        ["chhaati", "chhati", "chati", "chaati", "chhatee"],
        ["dhans*", "dhas*", "andar"],
      ],
      [["pasli", "pasliyan", "pasliya"], ["chal*"]],
    ],
    maxGap: 3,
  },
  { id: "convulsions", patterns: [[["jhatke", "jhatka", "daure", "daura", "fits"]]], maxGap: 0 },
  {
    id: "lethargy_or_limp",
    patterns: [[["sust", "susti", "dheela", "dhila", "dheeli", "dhili", "behosh"]]],
    maxGap: 0,
  },
  {
    id: "yellow_palms_soles",
    patterns: [[["peela", "peeli", "peele", "pila", "pili", "peelapan", "pilapan", "piliya", "peeliya"]]],
    maxGap: 0,
  },
  {
    id: "umbilical_pus_redness",
    patterns: [
      [
        ["naabhi", "nabhi", "naabhee"],
        ["mavaad", "mawad", "mavad", "pus", "laal", "lal", "laali", "lali"],
      ],
      [
        ["mavaad", "mawad", "mavad", "pus", "laal", "lal", "laali", "lali"],
        ["naabhi", "nabhi"],
      ],
    ],
    maxGap: 3,
  },
  { id: "body_warm_to_touch", patterns: [[["garam", "garm", "garmi"]]], maxGap: 0 },
  {
    id: "breastfed_exclusively",
    patterns: [
      [
        ["sirf", "keval", "only"],
        ["maa", "ma", "stan*"],
        ["doodh", "ka", "feeding"],
      ],
    ],
    maxGap: 1,
  },
  {
    id: "cord_care_advised",
    patterns: [
      [
        ["naabhi", "nabhi"],
        ["saaf", "sukha", "sookha", "care", "dekhbhal"],
      ],
    ],
    maxGap: 3,
  },
];

const ANC_SIGNS: SignSpec[] = [
  {
    id: "severe_headache",
    patterns: [
      [
        ["sir", "sar"],
        ["dard", "dukh*"],
      ],
      [["sirdard", "headache"]],
    ],
    maxGap: 1,
  },
  {
    id: "blurred_vision",
    patterns: [[["dhundhla", "dhundla", "dhundhala", "dhundala", "blur", "blurred"]]],
    maxGap: 0,
  },
  { id: "vaginal_bleeding", patterns: [[["khoon", "khun", "bleeding", "khoon*"]]], maxGap: 0 },
  {
    id: "swelling_face_hands",
    patterns: [[["sujan", "soojan", "sujaan", "swelling", "sooj*", "suj*"]]],
    maxGap: 0,
  },
  {
    id: "iron_folic_taking",
    patterns: [
      [
        ["iron", "ifa", "aayran"],
        ["goli", "goliyan", "tablet*"],
      ],
    ],
    maxGap: 3,
  },
];

const ALL_SIGN_TOKENS: Alt[] = [...HBNC_SIGNS, ...ANC_SIGNS].flatMap((s) => s.patterns.flatMap((p) => p[0]));

const CLAUSE_BREAK = /[,;।!?]|\.(\s|$)/;

/** Negation inside the span or within 3 tokens after it (stopping at a clause break or another sign). */
function negationAfter(src: string, toks: Tok[], m: SpanMatch): number {
  for (let k = m.start; k < m.end; k++) if (isNeg(toks[k].text)) return k;
  for (let k = m.end; k < Math.min(toks.length, m.end + 3); k++) {
    const gap = src.slice(toks[k - 1].end, toks[k].start);
    if (CLAUSE_BREAK.test(gap)) return -1;
    if (isNeg(toks[k].text)) return k;
    if (tokMatch(toks[k].text, ALL_SIGN_TOKENS)) return -1;
  }
  return -1;
}

function put(out: ExtractedFields, id: string, value: FieldValue, evidence: string) {
  out[id] = { value, confidence: HEURISTIC_CONFIDENCE, evidence };
}

function extractSigns(src: string, toks: Tok[], specs: SignSpec[], out: ExtractedFields) {
  for (const spec of specs) {
    let result: { value: boolean; evidence: string } | null = null;
    for (const pat of spec.patterns) {
      for (const m of findPattern(toks, pat, spec.maxGap)) {
        const negAt = negationAfter(src, toks, m);
        const endTok = negAt >= m.end ? negAt + 1 : m.end;
        const evidence = src.slice(toks[m.start].start, toks[endTok - 1].end);
        const value = negAt < 0;
        // Safety: any non-negated mention wins over a negated one.
        if (!result || (value && !result.value)) result = { value, evidence };
      }
    }
    if (result) put(out, spec.id, result.value, result.evidence);
  }
}

interface NumHit {
  value: number;
  start: number;
  end: number;
}

function numberRuns(toks: Tok[]): NumHit[] {
  const texts = toks.map((t) => t.text);
  const out: NumHit[] = [];
  let i = 0;
  while (i < texts.length) {
    const r = parseRunAt(texts, i);
    if (r && r.end > i) {
      out.push({ value: r.value, start: r.start, end: r.end });
      i = r.end;
    } else i++;
  }
  return out;
}

const KG = ["kg", "kilo", "kilogram", "kilos", "kgs"];
const TEMP_CUES = [
  "taapmaan",
  "tapman",
  "temperature",
  "temp",
  "bukhaar",
  "bukhar",
  "degree",
  "digri",
  "tapmaan",
];

function evidenceOf(src: string, toks: Tok[], a: number, b: number) {
  return src.slice(toks[a].start, toks[b - 1].end);
}

function extractNumbers(src: string, toks: Tok[], type: VisitType, out: ExtractedFields) {
  const runs = numberRuns(toks);
  for (const r of runs) {
    const next = toks[r.end]?.text ?? "";
    if (type === "HBNC") {
      if (KG.includes(next) && !out.weight_kg)
        put(out, "weight_kg", r.value, evidenceOf(src, toks, r.start, r.end + 1));
      else if (next === "din" && !out.baby_age_days_spoken)
        put(out, "baby_age_days_spoken", r.value, evidenceOf(src, toks, r.start, r.end + 1));
      if (!out.temperature_c && ((r.value >= 34 && r.value <= 42) || (r.value >= 93 && r.value <= 108))) {
        let cue = -1;
        for (let k = Math.max(0, r.start - 3); k < Math.min(toks.length, r.end + 3); k++) {
          if (k >= r.start && k < r.end) continue;
          if (TEMP_CUES.includes(toks[k].text)) {
            cue = k;
            break;
          }
        }
        if (cue >= 0) {
          const a = Math.min(cue, r.start);
          let b = Math.max(cue + 1, r.end);
          // keep an explicit unit right after the number in the evidence
          const after = toks[b]?.text;
          if (after && ["c", "celsius", "f", "fahrenheit", "degree"].includes(after)) b++;
          put(out, "temperature_c", r.value, evidenceOf(src, toks, a, b));
        }
      }
    } else {
      if (KG.includes(next) && !out.weight_kg_mother)
        put(out, "weight_kg_mother", r.value, evidenceOf(src, toks, r.start, r.end + 1));
      else if (
        ["mahine", "maheene", "mahina", "month", "months", "mahiney"].includes(next) &&
        !out.gestation_months
      )
        put(out, "gestation_months", r.value, evidenceOf(src, toks, r.start, r.end + 1));
      const prev = toks[r.start - 1]?.text;
      if ((prev === "hb" || prev === "hemoglobin" || prev === "haemoglobin") && !out.hb_value)
        put(out, "hb_value", r.value, evidenceOf(src, toks, r.start - 1, r.end));
    }
  }
}

function extractBP(src: string, toks: Tok[], out: ExtractedFields) {
  const texts = toks.map((t) => t.text);
  for (let k = 0; k < toks.length; k++) {
    const m = /^(\d{2,3})\/(\d{2,3})$/.exec(texts[k]);
    if (m) {
      const ev = src.slice(toks[k].start, toks[k].end);
      put(out, "bp_systolic", Number(m[1]), ev);
      put(out, "bp_diastolic", Number(m[2]), ev);
      return;
    }
    if (!["by", "/", "bai", "upon", "over"].includes(texts[k]) || k === 0) continue;
    for (let st = Math.max(0, k - 6); st < k; st++) {
      const left = parseRunAt(texts, st);
      if (!left || left.end !== k) continue;
      const right = parseRunAt(texts, k + 1);
      if (!right) break;
      const ev = src.slice(toks[st].start, toks[right.end - 1].end);
      const bp = parseBP(ev);
      if (bp) {
        put(out, "bp_systolic", bp[0], ev);
        put(out, "bp_diastolic", bp[1], ev);
        return;
      }
    }
  }
}

function extractFeeding(src: string, out: ExtractedFields) {
  const low = src.toLowerCase();
  const tests: [RegExp, string][] = [
    [
      /\b(doodh|dudh)\s+(bilkul\s+)?(nahi|nahin|nhi|nai)\s+(pee|pi|piya|peeta|peeti|pita|piti)\w*/,
      "not_feeding",
    ],
    [
      /\b(doodh|dudh)(\s+\w+){0,3}?\s+(nahi|nahin|nhi|nai)\s+(pee|pi|piya|peeta|peeti|pita|piti)\w*/,
      "not_feeding",
    ],
    [/\bstan(paan)?\s+(nahi|nahin|nhi|nai)\b/, "not_feeding"],
    [/\bkam\s+(doodh|dudh)\b/, "poor"],
    [/\bkam\s+(pee|pi|piya|peeta|peeti|pita|piti)\w*/, "poor"],
    [
      /\b(doodh|dudh)\s+((theek|thik|achhe|acche|achchhe|achche)(\s+se)?\s+)?(pee|pi)\s+(raha|rahi|rahe)\b/,
      "feeding_well",
    ],
  ];
  for (const [re, val] of tests) {
    const m = re.exec(low);
    if (m) {
      put(out, "feeding_status", val, src.slice(m.index, m.index + m[0].length));
      return;
    }
  }
}

function extractFetal(src: string, toks: Tok[], out: ExtractedFields) {
  for (let i = 0; i < toks.length; i++) {
    if (!["halchal", "harkat", "hilna", "movement"].includes(toks[i].text)) continue;
    for (let k = i + 1; k < Math.min(toks.length, i + 4); k++) {
      const t = toks[k].text;
      if (t === "kam") return put(out, "fetal_movement", "reduced", evidenceOf(src, toks, i, k + 1));
      if (isNeg(t) || t === "band")
        return put(out, "fetal_movement", "absent", evidenceOf(src, toks, i, k + 1));
      if (["theek", "thik", "achhi", "normal", "sahi"].includes(t))
        return put(out, "fetal_movement", "normal", evidenceOf(src, toks, i, k + 1));
    }
  }
}

export function heuristicExtract(raw: string, type: VisitType): ExtractedFields {
  const src = heuristicSource(raw);
  const toks = tokenizeWithOffsets(src);
  const out: ExtractedFields = {};
  if (type === "HBNC") {
    extractNumbers(src, toks, type, out);
    extractFeeding(src, out);
    extractSigns(src, toks, HBNC_SIGNS, out);
  } else {
    extractBP(src, toks, out);
    extractNumbers(src, toks, type, out);
    extractSigns(src, toks, ANC_SIGNS, out);
    extractFetal(src, toks, out);
  }
  for (const f of spokenFields(type)) {
    if (!out[f.id]) out[f.id] = { value: null, confidence: 0, evidence: null };
  }
  return out;
}

/** Detect sweep signs in a short follow-up answer. */
export function detectSigns(
  answer: string,
  ids: string[],
): Record<string, { value: boolean; evidence: string }> {
  const src = heuristicSource(answer);
  const toks = tokenizeWithOffsets(src);
  const out: ExtractedFields = {};
  extractSigns(
    src,
    toks,
    HBNC_SIGNS.filter((s) => ids.includes(s.id)),
    out,
  );
  const r: Record<string, { value: boolean; evidence: string }> = {};
  for (const [k, v] of Object.entries(out))
    r[k] = { value: v.value as boolean, evidence: v.evidence ?? answer };
  return r;
}
