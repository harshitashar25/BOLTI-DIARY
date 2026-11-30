// Pure orchestration shared by live mode, Demo Mode and the eval.
// normalise → resolve → visitType → extraction → evidence → crosscheck → derive → validate → followups → rules → readback
import type {
  Asha,
  Beneficiary,
  Disagreement,
  EditLogEntry,
  ExtractedFields,
  FieldValue,
  FollowupItem,
  Household,
  RecordFields,
  ResolveResult,
  RuleHit,
  VisitType,
} from "./types";
import { normaliseTranscript } from "./normalise";
import { resolveBeneficiary } from "./resolve";
import { detectVisitType } from "./visitType";
import { heuristicExtract } from "./heuristic";
import { checkEvidence } from "./evidence";
import { crossCheck } from "./crosscheck";
import { deriveFields } from "./derive";
import { validateRecord } from "./validate";
import { buildFollowupQueue, parseAnswer, QUESTIONS } from "./followups";
import { evaluateRules } from "./rules";
import { buildReadback } from "./readback";
import { spokenFields, fieldDef } from "./schemas";
import { flattenBeneficiaries, ASHA } from "./seedData";

export type Extractor = "llm-result" | "heuristic";

export interface PipelineCtx {
  visitType?: VisitType;
  households?: Household[];
  beneficiaries?: Beneficiary[];
  today: string;
  nowTime?: string;
  birthWeightKg?: number;
  extraction?: ExtractedFields | null;
  extractor: Extractor;
  beneficiaryId?: string | null;
  asha?: Asha;
  recordId?: string;
  sttProvider?: string;
  acked?: string[];
}

export interface VisitState {
  transcriptRaw: string;
  transcriptNorm: string;
  visitType: VisitType;
  beneficiary: Beneficiary | null;
  resolve: ResolveResult;
  extractor: Extractor;
  fields: RecordFields;
  flags: string[];
  disagreements: Disagreement[];
  asked: string[];
  followupCount: number;
  followupQueue: FollowupItem[];
  chipsNeeded: boolean;
  hits: RuleHit[];
  cannotCheck: string[];
  readbackText: string;
  editLog: EditLogEntry[];
  acked: string[];
  meta: {
    today: string;
    nowTime: string;
    recordId: string;
    sttProvider: string;
    asha: Asha;
    birthWeightKg?: number;
  };
}

function onlySpoken(ex: ExtractedFields | null | undefined, type: VisitType): ExtractedFields {
  const out: ExtractedFields = {};
  for (const f of spokenFields(type)) {
    const x = ex?.[f.id];
    out[f.id] = x
      ? { value: x.value ?? null, confidence: clamp01(x.confidence), evidence: x.evidence ?? null }
      : { value: null, confidence: 0, evidence: null };
  }
  return out;
}

function clamp01(n: unknown): number {
  const x = Number(n);
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}

export function runTranscript(transcriptRaw: string, ctx: PipelineCtx): VisitState {
  const raw = transcriptRaw || "";
  const norm = normaliseTranscript(raw);
  const bens = ctx.beneficiaries ?? flattenBeneficiaries(ctx.households ?? []);
  const resolve: ResolveResult = ctx.beneficiaryId
    ? { beneficiaryId: ctx.beneficiaryId, ambiguity: [], ward: null }
    : resolveBeneficiary(norm, bens);
  const beneficiary = bens.find((b) => b.id === resolve.beneficiaryId) ?? null;
  const visitType: VisitType = ctx.visitType ?? detectVisitType(norm, beneficiary?.role) ?? "HBNC";

  const useLlm = ctx.extractor === "llm-result" && !!ctx.extraction;
  const extraction = useLlm ? onlySpoken(ctx.extraction, visitType) : heuristicExtract(raw, visitType);
  const ev = checkEvidence(extraction, raw, norm, visitType);
  let disagreements: Disagreement[] = [];
  const rulesFilled = new Set<string>();
  if (useLlm) {
    const heur = heuristicExtract(raw, visitType);
    disagreements = crossCheck(ev.fields, heur);
    // Gap-fill: where the (evidence-checked) LLM value is empty, use the rule-based value if it
    // passes the same evidence check. An explicit LLM value is never overwritten.
    const hev = checkEvidence(heur, raw, norm, visitType).fields;
    for (const [id, h] of Object.entries(hev)) {
      if (h.value !== null && (ev.fields[id]?.value ?? null) === null) {
        ev.fields[id] = h;
        rulesFilled.add(id);
      }
    }
    disagreements = disagreements.filter((d) => !rulesFilled.has(d.fieldId));
  }

  const meta = {
    today: ctx.today,
    nowTime: ctx.nowTime ?? "10:00",
    recordId: ctx.recordId ?? "draft",
    sttProvider: ctx.sttProvider ?? (useLlm ? "llm" : "heuristic"),
    asha: ctx.asha ?? ASHA,
    birthWeightKg: ctx.birthWeightKg,
  };
  const fields: RecordFields = {};
  for (const [id, f] of Object.entries(ev.fields)) {
    fields[id] = {
      value: f.value,
      confidence: f.confidence,
      evidence: f.evidence,
      source: "speech",
      status: "ok",
      flags: rulesFilled.has(id) ? ["rules_fill"] : [],
    };
  }
  const state: VisitState = {
    transcriptRaw: raw,
    transcriptNorm: norm,
    visitType,
    beneficiary,
    resolve,
    extractor: useLlm ? "llm-result" : "heuristic",
    fields,
    flags: ev.flags,
    disagreements,
    asked: [],
    followupCount: 0,
    followupQueue: [],
    chipsNeeded: false,
    hits: [],
    cannotCheck: [],
    readbackText: "",
    editLog: [],
    acked: ctx.acked ?? [],
    meta,
  };
  return finalize(state);
}

function rederive(state: VisitState): RecordFields {
  const gm = state.fields.gestation_months?.value;
  const derived = deriveFields({
    type: state.visitType,
    recordId: state.meta.recordId,
    beneficiary: state.beneficiary,
    asha: state.meta.asha,
    visitDate: state.meta.today,
    visitTime: state.meta.nowTime,
    sttProvider: state.meta.sttProvider,
    gestationMonths: typeof gm === "number" ? gm : null,
    birthWeightKg: state.meta.birthWeightKg,
  });
  const spoken: RecordFields = {};
  for (const [id, f] of Object.entries(state.fields)) if (f.source !== "derived") spoken[id] = f;
  return { ...spoken, ...derived };
}

/** Re-derive, validate, rebuild queue, re-run rules and read-back. */
export function finalize(state: VisitState): VisitState {
  const fields = validateRecord(rederive(state), state.visitType);
  const openDisagreements = state.disagreements.filter((d) => {
    const ask = fieldDef(state.visitType, d.fieldId)?.askId;
    return !ask || !state.asked.includes(ask);
  });
  const followupQueue = buildFollowupQueue(
    fields,
    state.visitType,
    openDisagreements,
    state.asked,
    state.followupCount,
  );
  const { hits, cannotCheck } = evaluateRules(fields, state.visitType, { acked: state.acked });
  const b = state.beneficiary;
  const name = b ? (b.motherNameHi ?? b.displayNameHi) : "लाभार्थी";
  const readbackText = buildReadback(name, fields, state.visitType, cannotCheck);
  return { ...state, fields, followupQueue, hits, cannotCheck, readbackText };
}

export function applyFollowupAnswer(
  state: VisitState,
  questionId: string,
  answerTranscript: string,
  nowIso = new Date(0).toISOString(),
): VisitState {
  const fields: RecordFields = { ...state.fields };
  const flags = [...state.flags];
  const editLog = [...state.editLog];
  const pr = parseAnswer(fields, questionId, answerTranscript, nowIso);
  const ansNorm = normaliseTranscript(answerTranscript);
  for (const [id, x] of Object.entries(pr.set)) {
    const prev = fields[id];
    const sticky = pr.stickyFlags[id] ?? [];
    if (sticky.includes("converted_from_f")) {
      fields[id] = {
        ...prev,
        value: x.value,
        confidence: x.confidence,
        source: "followup",
        questionId,
        flags: [...prev.flags, ...sticky],
      };
      continue;
    }
    const ev = checkEvidence(
      { [id]: { value: x.value, confidence: x.confidence, evidence: x.evidence } },
      answerTranscript,
      ansNorm,
      state.visitType,
    );
    flags.push(...ev.flags);
    const r = ev.fields[id];
    if (r.value === null) continue;
    fields[id] = {
      value: r.value,
      confidence: r.confidence,
      evidence: r.evidence,
      source: "followup",
      status: "ok",
      flags: [...(prev?.flags ?? []), ...sticky],
      questionId,
    };
  }
  for (const [id, sticky] of Object.entries(pr.stickyFlags)) {
    if (pr.set[id]) continue;
    const prev = fields[id];
    if (prev) fields[id] = { ...prev, flags: [...new Set([...prev.flags, ...sticky])] };
  }
  editLog.push(...pr.editLog);
  if (!pr.understood) flags.push(`followup_unclear:${questionId}`);
  return finalize({
    ...state,
    fields,
    flags,
    editLog,
    asked: [...state.asked, questionId],
    followupCount: state.followupCount + 1,
    chipsNeeded: questionId === "q_sweep" ? pr.chipsNeeded : state.chipsNeeded,
  });
}

/** Manual edit from the Review screen or a sweep chip tap. */
export function applyManualEdit(
  state: VisitState,
  fieldId: string,
  value: FieldValue,
  nowIso: string,
  reason: EditLogEntry["reason"] = "manual",
): VisitState {
  const prev = state.fields[fieldId];
  const fields: RecordFields = {
    ...state.fields,
    [fieldId]: { value, confidence: 1, evidence: null, source: "manual", status: "ok", flags: [] },
  };
  const editLog = [...state.editLog, { fieldId, from: prev?.value ?? null, to: value, reason, at: nowIso }];
  const chipsNeeded = reason === "chip" ? false : state.chipsNeeded;
  return finalize({ ...state, fields, editLog, chipsNeeded });
}

export function questionFields(questionId: string): string[] {
  return QUESTIONS[questionId]?.fieldIds ?? [];
}
