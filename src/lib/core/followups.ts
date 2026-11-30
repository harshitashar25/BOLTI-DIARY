// Follow-up question queue (max 3 per visit) and answer parsing.
import type { Disagreement, FollowupItem, RecordFields, VisitType, EditLogEntry, FieldValue } from "./types";
import { fieldDef, SWEEP_FIELDS } from "./schemas";
import { tokenize, hasNeg } from "./tokens";
import { numbersIn, parseBP, romaniseDevanagari } from "./numbers";
import { detectSigns } from "./heuristic";
import { fToC } from "./validate";

export const MAX_FOLLOWUPS = 3;

export const QUESTIONS: Record<string, { fieldIds: string[]; kind: FollowupItem["kind"] }> = {
  q_unit: { fieldIds: ["temperature_c"], kind: "unit" },
  q_temp: { fieldIds: ["temperature_c"], kind: "number" },
  q_weight: { fieldIds: ["weight_kg"], kind: "number" },
  q_feeding: { fieldIds: ["feeding_status"], kind: "enum" },
  q_breathing: { fieldIds: ["fast_breathing"], kind: "yesno" },
  q_sweep: { fieldIds: SWEEP_FIELDS, kind: "sweep" },
  q_bp: { fieldIds: ["bp_systolic", "bp_diastolic"], kind: "bp" },
  q_months: { fieldIds: ["gestation_months"], kind: "number" },
  q_headache: { fieldIds: ["severe_headache", "blurred_vision"], kind: "yesno" },
  q_bleeding: { fieldIds: ["vaginal_bleeding"], kind: "yesno" },
  q_swelling: { fieldIds: ["swelling_face_hands"], kind: "yesno" },
};

const NUM_RANGES: Record<string, [number, number][]> = {
  temperature_c: [
    [34, 42],
    [93, 108],
  ],
  weight_kg: [[0.8, 6]],
  gestation_months: [[1, 10]],
};

function needs(fields: RecordFields, id: string): boolean {
  const f = fields[id];
  return !f || f.status === "missing" || f.status === "needs_confirmation";
}

export function buildFollowupQueue(
  fields: RecordFields,
  type: VisitType,
  disagreements: Disagreement[],
  asked: string[],
  followupCount: number,
): FollowupItem[] {
  const q: FollowupItem[] = [];
  const add = (questionId: string, reason: FollowupItem["reason"]) => {
    if (asked.includes(questionId) || q.some((x) => x.questionId === questionId)) return;
    const def = QUESTIONS[questionId];
    q.push({ questionId, fieldIds: def.fieldIds, kind: def.kind, reason });
  };
  const reasonOf = (id: string): FollowupItem["reason"] =>
    fields[id]?.status === "needs_confirmation" ? "needs_confirmation" : "missing";

  if (type === "HBNC") {
    const temp = fields.temperature_c;
    if (temp?.flags.includes("maybe_fahrenheit")) add("q_unit", "unit");
    for (const d of disagreements) {
      const ask = fieldDef(type, d.fieldId)?.askId;
      if (ask) add(ask, "disagreement");
    }
    if (needs(fields, "temperature_c") && !temp?.flags.includes("maybe_fahrenheit"))
      add("q_temp", reasonOf("temperature_c"));
    if (needs(fields, "feeding_status")) add("q_feeding", reasonOf("feeding_status"));
    if (needs(fields, "fast_breathing")) add("q_breathing", reasonOf("fast_breathing"));
    if (SWEEP_FIELDS.some((id) => needs(fields, id))) add("q_sweep", "missing");
    if (needs(fields, "weight_kg")) add("q_weight", reasonOf("weight_kg"));
  } else {
    for (const d of disagreements) {
      const ask = fieldDef(type, d.fieldId)?.askId;
      if (ask) add(ask, "disagreement");
    }
    if (needs(fields, "bp_systolic") || needs(fields, "bp_diastolic")) add("q_bp", "missing");
    if (needs(fields, "gestation_months")) add("q_months", reasonOf("gestation_months"));
    if (needs(fields, "severe_headache") || needs(fields, "blurred_vision")) add("q_headache", "missing");
    if (needs(fields, "vaginal_bleeding")) add("q_bleeding", reasonOf("vaginal_bleeding"));
    if (needs(fields, "swelling_face_hands")) add("q_swelling", reasonOf("swelling_face_hands"));
  }
  return q.slice(0, Math.max(0, MAX_FOLLOWUPS - followupCount));
}

const YES = new Set(["haan", "ha", "haa", "han", "haanji", "hanji", "ji", "yes", "hai", "hain", "हाँ", "हां"]);

/** true / false / null from a short yes-no answer. Negation wins. */
export function parseYesNo(answer: string): boolean | null {
  const t = tokenize(romaniseDevanagari(answer));
  if (hasNeg(t)) return false;
  const joined = ` ${t.join(" ")} `;
  if (
    t.some((x) => YES.has(x)) ||
    joined.includes(" ho raha ") ||
    joined.includes(" ho rahi ") ||
    joined.includes(" aa raha ")
  )
    return true;
  return null;
}

export function parseNumberAnswer(answer: string, fieldId: string): number | null {
  const ranges = NUM_RANGES[fieldId];
  for (const n of numbersIn(answer)) {
    if (!ranges || ranges.some(([a, b]) => n >= a && n <= b)) return n;
  }
  return null;
}

export function parseFeedingAnswer(answer: string): string | null {
  const t = tokenize(romaniseDevanagari(answer));
  if (t.includes("kam") || t.includes("thoda")) return "poor";
  if (hasNeg(t)) return "not_feeding";
  if (
    parseYesNo(answer) === true ||
    t.some((x) => ["theek", "thik", "achhe", "acche", "achha", "accha"].includes(x))
  )
    return "feeding_well";
  return null;
}

export function parseUnitAnswer(answer: string): "F" | "C" | null {
  const t = tokenize(romaniseDevanagari(answer));
  if (t.some((x) => ["fahrenheit", "farenhite", "farenheit", "f", "farenhait", "fahrenhait"].includes(x)))
    return "F";
  if (t.some((x) => ["celsius", "c", "selsius", "celcius", "sentigrade", "centigrade"].includes(x)))
    return "C";
  return null;
}

export interface AnswerResult {
  /** proposed values (pre evidence check), keyed by field */
  set: Record<string, { value: FieldValue; evidence: string; confidence: number }>;
  editLog: EditLogEntry[];
  /** flags added to fields without changing values */
  stickyFlags: Record<string, string[]>;
  chipsNeeded: boolean;
  understood: boolean;
}

export function parseAnswer(
  fields: RecordFields,
  questionId: string,
  answer: string,
  nowIso: string,
): AnswerResult {
  const r: AnswerResult = { set: {}, editLog: [], stickyFlags: {}, chipsNeeded: false, understood: false };
  const ev = answer.trim();
  const CONF = 0.9;
  switch (questionId) {
    case "q_temp":
    case "q_weight":
    case "q_months": {
      const id = QUESTIONS[questionId].fieldIds[0];
      const n = parseNumberAnswer(answer, id);
      if (n !== null) {
        r.set[id] = { value: n, evidence: ev, confidence: CONF };
        r.understood = true;
      }
      break;
    }
    case "q_bp": {
      const bp = parseBP(answer);
      if (bp) {
        r.set.bp_systolic = { value: bp[0], evidence: ev, confidence: CONF };
        r.set.bp_diastolic = { value: bp[1], evidence: ev, confidence: CONF };
        r.understood = true;
      }
      break;
    }
    case "q_feeding": {
      const v = parseFeedingAnswer(answer);
      if (v) {
        r.set.feeding_status = { value: v, evidence: ev, confidence: CONF };
        r.understood = true;
      }
      break;
    }
    case "q_breathing":
    case "q_bleeding":
    case "q_swelling": {
      const id = QUESTIONS[questionId].fieldIds[0];
      const yn = parseYesNo(answer);
      if (yn !== null) {
        r.set[id] = { value: yn, evidence: ev, confidence: CONF };
        r.understood = true;
      }
      break;
    }
    case "q_headache": {
      const yn = parseYesNo(answer);
      if (yn === false) {
        r.set.severe_headache = { value: false, evidence: ev, confidence: CONF };
        r.set.blurred_vision = { value: false, evidence: ev, confidence: CONF };
        r.understood = true;
      } else if (yn === true) {
        const t = tokenize(romaniseDevanagari(answer)).join(" ");
        const vision = /dhundh?l|blur/.test(t);
        const head = /\b(sir|sar)\b|dard/.test(t);
        if (vision) r.set.blurred_vision = { value: true, evidence: ev, confidence: CONF };
        if (head || !vision) r.set.severe_headache = { value: true, evidence: ev, confidence: CONF };
        r.understood = true;
      }
      break;
    }
    case "q_sweep": {
      const found = detectSigns(answer, SWEEP_FIELDS);
      if (Object.keys(found).length) {
        for (const [id, x] of Object.entries(found))
          r.set[id] = { value: x.value, evidence: x.evidence, confidence: CONF };
        r.understood = true;
      } else if (hasNeg(tokenize(romaniseDevanagari(answer)))) {
        for (const id of SWEEP_FIELDS) {
          if (fields[id]?.value === null || fields[id]?.value === undefined)
            r.set[id] = { value: false, evidence: ev, confidence: CONF };
        }
        r.understood = true;
      } else if (parseYesNo(answer) === true) {
        r.chipsNeeded = true;
        r.understood = true;
      }
      break;
    }
    case "q_unit": {
      const u = parseUnitAnswer(answer);
      const t = fields.temperature_c;
      if (u && t && typeof t.value === "number") {
        r.understood = true;
        if (u === "F" && !t.flags.includes("converted_from_f")) {
          const c = fToC(t.value);
          r.editLog.push({ fieldId: "temperature_c", from: t.value, to: c, reason: "q_unit", at: nowIso });
          r.set.temperature_c = { value: c, evidence: t.evidence ?? ev, confidence: CONF };
          r.stickyFlags.temperature_c = ["converted_from_f"];
        } else if (u === "C") {
          r.stickyFlags.temperature_c = ["unit_confirmed_c"];
        }
      }
      break;
    }
  }
  return r;
}
