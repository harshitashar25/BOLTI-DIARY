// Derived fields: computed in code, never spoken, never from the LLM.
import type { Asha, Beneficiary, FieldValue, RecordField, RecordFields, VisitType } from "./types";
import { addDays, daysBetween } from "./dates";

export const HBNC_SCHEDULE = [3, 7, 14, 21, 28, 42];

export function ageDays(dob: string, visitDate: string): number {
  return daysBetween(dob, visitDate);
}

export function visitNumber(age: number): { day: number; offSchedule: boolean } {
  let day = HBNC_SCHEDULE[0];
  for (const d of HBNC_SCHEDULE) if (d <= age) day = d;
  // distance to the nearest scheduled day
  const nearest = Math.min(...HBNC_SCHEDULE.map((d) => Math.abs(age - d)));
  return { day, offSchedule: nearest > 2 };
}

export function nextHbncDue(dob: string, age: number): string | null {
  const next = HBNC_SCHEDULE.find((d) => d > age);
  return next === undefined ? null : addDays(dob, next);
}

export function weeksRange(months: number): [number, number] {
  return [Math.round(months * 4.3 - 2), Math.round(months * 4.3 + 1)];
}

export function trimester(months: number): 1 | 2 | 3 {
  return months <= 3 ? 1 : months <= 6 ? 2 : 3;
}

function d(value: FieldValue, flags: string[] = []): RecordField {
  return { value, confidence: 1, evidence: null, source: "derived", status: "ok", flags };
}

export interface DeriveCtx {
  type: VisitType;
  recordId: string;
  beneficiary: Beneficiary | null;
  asha: Asha;
  visitDate: string;
  visitTime: string;
  sttProvider: string;
  gestationMonths?: number | null;
  birthWeightKg?: number;
}

export function deriveFields(ctx: DeriveCtx): RecordFields {
  const b = ctx.beneficiary;
  const out: RecordFields = {
    recordId: d(ctx.recordId),
    beneficiaryId: d(b?.id ?? null),
    ashaId: d(ctx.asha.id),
    ashaName: d(ctx.asha.name),
    village: d(b?.village ?? ctx.asha.village),
    ward: d(b?.ward ?? null),
    visitDate: d(ctx.visitDate),
    sttProvider: d(ctx.sttProvider),
  };
  if (ctx.type === "HBNC") {
    out.babyName = d(b?.displayName ?? null);
    out.motherName = d(b?.motherName ?? null);
    out.babyDob = d(b?.dob ?? null);
    out.birth_weight_kg = d(ctx.birthWeightKg ?? b?.birthWeightKg ?? null);
    out.visitTime = d(ctx.visitTime);
    if (b?.dob) {
      const age = ageDays(b.dob, ctx.visitDate);
      const vn = visitNumber(age);
      out.age_days = d(age);
      out.visit_number = d(vn.day, vn.offSchedule ? ["off_schedule"] : []);
      out.next_due_date = d(nextHbncDue(b.dob, age));
    } else {
      out.age_days = d(null);
      out.visit_number = d(null);
      out.next_due_date = d(null);
    }
  } else {
    out.womanName = d(b?.displayName ?? null);
    const m = ctx.gestationMonths;
    if (typeof m === "number" && m >= 1 && m <= 10) {
      const [lo, hi] = weeksRange(m);
      out.gestation_weeks_range = d(`${lo}–${hi}`);
      out.trimester = d(trimester(m));
    } else {
      out.gestation_weeks_range = d(null);
      out.trimester = d(null);
    }
    out.nextDueDate = d(addDays(ctx.visitDate, 28));
  }
  return out;
}
