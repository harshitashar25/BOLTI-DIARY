"use client";
// Client orchestration: persists pipeline state in Dexie and writes alert/referral/due-list rows.
import { db, logDebug, type VisitRow } from "./db";
import { todayStr } from "./seed";
import { uid } from "@/lib/core/uid";
import { localTime } from "@/lib/core/dates";
import { addDays } from "@/lib/core/dates";
import {
  runTranscript,
  applyFollowupAnswer,
  applyManualEdit,
  type VisitState,
  type Extractor,
} from "@/lib/core/pipeline";
import type { ExtractedFields, FieldValue, VisitType } from "@/lib/core/types";
import { ASHA } from "@/lib/core/seedData";
import { detectVisitType } from "@/lib/core/visitType";
import { extractFields, ApiError } from "./api";

export interface NewVisitInput {
  transcript: string;
  extraction: ExtractedFields | null;
  extractor: Extractor;
  sttProvider: string;
  durationSec: number;
  repromptCount: number;
  demoClipId?: string;
  beneficiaryId?: string | null;
  visitType?: VisitType;
  visitId?: string;
}

function rowFromState(prev: Partial<VisitRow>, s: VisitState): VisitRow {
  return {
    id: s.meta.recordId,
    type: s.visitType,
    beneficiaryId: s.beneficiary?.id ?? null,
    transcriptRaw: s.transcriptRaw,
    transcriptNorm: s.transcriptNorm,
    sttProvider: s.meta.sttProvider,
    durationSec: prev.durationSec ?? 0,
    repromptCount: prev.repromptCount ?? 0,
    followupCount: s.followupCount,
    disagreements: s.disagreements,
    flags: s.flags,
    cannotCheck: s.cannotCheck,
    fields: s.fields,
    editLog: s.editLog,
    hits: s.hits,
    status: prev.status ?? "draft",
    demoReplay: prev.demoReplay ?? false,
    demoClipId: prev.demoClipId,
    extractor: s.extractor,
    extraction: prev.extraction ?? null,
    state: s,
    alertedRuleIds: prev.alertedRuleIds ?? [],
    createdAt: prev.createdAt ?? Date.now(),
    confirmedAt: prev.confirmedAt,
  };
}

export async function createVisit(input: NewVisitInput): Promise<VisitRow> {
  const d = db();
  const beneficiaries = await d.beneficiaries.toArray();
  const id = input.visitId ?? uid("v");
  const now = new Date();
  const s = runTranscript(input.transcript, {
    beneficiaries,
    today: todayStr(),
    nowTime: localTime(now),
    extraction: input.extraction,
    extractor: input.extractor,
    beneficiaryId: input.beneficiaryId ?? undefined,
    visitType: input.visitType,
    asha: ASHA,
    recordId: id,
    sttProvider: input.sttProvider,
  });
  const row = rowFromState(
    {
      durationSec: input.durationSec,
      repromptCount: input.repromptCount,
      demoReplay: !!input.demoClipId,
      demoClipId: input.demoClipId,
      extraction: input.extraction,
      status: "draft",
    },
    s,
  );
  await d.visits.put(row);
  await syncAlerts(row);
  await logDebug("visit_created", `${row.type}:${row.extractor}`);
  return row;
}

/** Re-run the pipeline for the same transcript (beneficiary or type change). Keeps follow-ups only if nothing asked yet. */
export async function rerunVisit(visitId: string, patch: { beneficiaryId?: string; visitType?: VisitType }) {
  const d = db();
  const v = await d.visits.get(visitId);
  if (!v) return null;
  const beneficiaries = await d.beneficiaries.toArray();
  // A type switch invalidates an extraction made for the other register: use the keyless extractor.
  const typeChanged = !!patch.visitType && patch.visitType !== v.type;
  const extraction = typeChanged ? null : v.extraction;
  const s = runTranscript(v.transcriptRaw, {
    beneficiaries,
    today: v.state.meta.today,
    nowTime: v.state.meta.nowTime,
    extraction,
    extractor: extraction ? "llm-result" : "heuristic",
    beneficiaryId: patch.beneficiaryId ?? v.beneficiaryId ?? undefined,
    visitType: patch.visitType ?? (patch.beneficiaryId ? undefined : v.type),
    asha: ASHA,
    recordId: v.id,
    sttProvider: v.sttProvider,
  });
  const row = rowFromState({ ...v, extraction }, s);
  await d.visits.put(row);
  await syncAlerts(row);
  return row;
}

export async function saveState(visitId: string, s: VisitState) {
  const d = db();
  const v = await d.visits.get(visitId);
  if (!v) return null;
  const row = rowFromState(v, s);
  await d.visits.put(row);
  await syncAlerts(row);
  return row;
}

export async function answerFollowup(visitId: string, questionId: string, answer: string) {
  const v = await db().visits.get(visitId);
  if (!v) return null;
  return saveState(visitId, applyFollowupAnswer(v.state, questionId, answer, new Date().toISOString()));
}

export async function manualEdit(
  visitId: string,
  fieldId: string,
  value: FieldValue,
  reason: "manual" | "chip" = "manual",
) {
  const v = await db().visits.get(visitId);
  if (!v) return null;
  return saveState(visitId, applyManualEdit(v.state, fieldId, value, new Date().toISOString(), reason));
}

/** Writes alert + referral rows for red hits as soon as they appear (idempotent). */
export async function syncAlerts(v: VisitRow) {
  const d = db();
  const existing = await d.alerts.where("visitId").equals(v.id).toArray();
  const have = new Set(existing.map((a) => a.ruleId));
  for (const h of v.hits) {
    if (have.has(h.ruleId)) continue;
    await d.alerts.put({
      id: uid("al"),
      visitId: v.id,
      beneficiaryId: v.beneficiaryId,
      ruleId: h.ruleId,
      severity: h.severity,
      messageHi: h.messageHi,
      createdAt: Date.now(),
      acknowledged: false,
    });
    if (h.severity === "red") {
      await d.referrals.put({
        id: uid("rf"),
        visitId: v.id,
        beneficiaryId: v.beneficiaryId,
        ruleId: h.ruleId,
        reason: h.messageHi,
        facilityHint: "ANM / PHC",
        createdAt: Date.now(),
        status: "logged",
      });
    }
  }
}

export async function markAlerted(visitId: string, ruleIds: string[]) {
  const d = db();
  const v = await d.visits.get(visitId);
  if (!v) return;
  await d.visits.update(visitId, { alertedRuleIds: [...new Set([...(v.alertedRuleIds ?? []), ...ruleIds])] });
}

/** Red hits the ASHA has not yet been shown on the Alert screen. */
export function unseenRed(v: VisitRow): string[] {
  return v.hits
    .filter((h) => h.severity === "red" && !(v.alertedRuleIds ?? []).includes(h.ruleId))
    .map((h) => h.ruleId);
}

export async function confirmVisit(visitId: string) {
  const d = db();
  const v = await d.visits.get(visitId);
  if (!v) return;
  const today = todayStr();
  const ben = v.beneficiaryId ? await d.beneficiaries.get(v.beneficiaryId) : undefined;
  await d.transaction("rw", [d.visits, d.pendingAudio, d.dueList], async () => {
    await d.visits.update(visitId, { status: "confirmed", confirmedAt: Date.now() });
    // Raw audio is deleted on confirmation.
    const audio = await d.pendingAudio.toArray();
    await d.pendingAudio.bulkDelete(audio.filter((a) => a.context.visitId === visitId).map((a) => a.id));
    if (v.beneficiaryId) {
      const due = await d.dueList.where("beneficiaryId").equals(v.beneficiaryId).toArray();
      const open = due.find((x) => !x.done && x.date <= today); // never tick off a future visit
      if (open) await d.dueList.update(open.id, { done: true, doneVisitId: visitId, completedDate: today });
      const nextDate = (v.type === "HBNC" ? v.fields.next_due_date?.value : v.fields.nextDueDate?.value) as
        string | null;
      if (nextDate) {
        await d.dueList.put({
          id: `due-${v.beneficiaryId}-${nextDate}`,
          date: nextDate,
          beneficiaryId: v.beneficiaryId,
          type: v.type,
          labelHi: ben?.labelHi ?? "",
          done: false,
        });
      }
    }
  });
  const fresh = await d.visits.get(visitId);
  if (fresh) await syncAlerts(fresh);
  await logDebug("visit_confirmed", v.type);
}

/** Live extraction with graceful fallback to the keyless heuristic. */
export async function extractOrHeuristic(
  transcript: string,
  visitTypeHint: VisitType | null,
): Promise<{ extraction: ExtractedFields | null; extractor: Extractor; reason?: string }> {
  const type = visitTypeHint ?? detectVisitType(transcript.toLowerCase()) ?? "HBNC";
  try {
    const r = await extractFields(transcript, type);
    return { extraction: r.fields, extractor: "llm-result" };
  } catch (e) {
    return { extraction: null, extractor: "heuristic", reason: e instanceof ApiError ? e.code : "error" };
  }
}

export function dueDateFrom(d: string, n: number) {
  return addDays(d, n);
}
