// Validation sets status/flags/suggestions. It NEVER changes a value.
import type { RecordFields, VisitType, RecordField } from "./types";
import { schemaFor } from "./schemas";
import { tokenize } from "./tokens";

export function fToC(f: number): number {
  return Math.round((((f - 32) * 5) / 9) * 10) / 10;
}

export function validateRecord(fields: RecordFields, type: VisitType): RecordFields {
  const schema = schemaFor(type);
  const out: RecordFields = {};
  for (const [id, f] of Object.entries(fields)) {
    if (f.source === "derived") {
      out[id] = { ...f, flags: [...f.flags] };
      continue;
    }
    // reset computed status; keep "sticky" flags set by follow-ups
    const sticky = f.flags.filter(
      (x) => x === "unit_confirmed_c" || x === "converted_from_f" || x === "followup_unclear" || x === "rules_fill",
    );
    out[id] = { ...f, flags: sticky, status: "ok", suggestion: undefined };
  }
  const mark = (id: string, flag: string) => {
    const f = out[id];
    if (!f) return;
    if (!f.flags.includes(flag)) f.flags.push(flag);
    if (f.value !== null) f.status = "needs_confirmation";
  };
  for (const def of schema.fields) {
    const f = out[def.id];
    if (!f) continue;
    if (f.value === null || f.value === undefined) {
      f.status = "missing";
      continue;
    }
    if (def.type === "number" && typeof f.value === "number") {
      const v = f.value;
      if (def.id === "temperature_c" && v >= 93 && v <= 108 && !f.flags.includes("unit_confirmed_c")) {
        const toks = tokenize(f.evidence ?? "");
        if (!toks.includes("c") && !toks.includes("celsius")) {
          mark(def.id, "maybe_fahrenheit");
          f.suggestion = fToC(v);
          continue;
        }
      }
      if (def.range && (v < def.range[0] || v > def.range[1])) mark(def.id, "out_of_range");
    }
    if (def.type === "enum" && def.enum && !def.enum.includes(String(f.value))) mark(def.id, "invalid_enum");
    if (f.source !== "manual" && f.confidence < 0.5) mark(def.id, "low_confidence");
  }
  // contradictions
  if (
    type === "HBNC" &&
    out.breastfed_exclusively?.value === true &&
    out.feeding_status?.value === "not_feeding"
  ) {
    mark("breastfed_exclusively", "contradiction");
    mark("feeding_status", "contradiction");
  }
  if (type === "ANC") {
    const s = out.bp_systolic?.value;
    const dd = out.bp_diastolic?.value;
    if (typeof s === "number" && typeof dd === "number" && dd >= s) {
      mark("bp_systolic", "contradiction");
      mark("bp_diastolic", "contradiction");
    }
  }
  // spoken age vs derived age
  if (type === "HBNC") {
    const sp = out.baby_age_days_spoken?.value;
    const dv = out.age_days?.value;
    if (typeof sp === "number" && typeof dv === "number" && Math.abs(sp - dv) > 1)
      mark("baby_age_days_spoken", "age_mismatch");
  }
  return out;
}

export function isAmber(f: RecordField | undefined): boolean {
  return !!f && f.status === "needs_confirmation";
}
