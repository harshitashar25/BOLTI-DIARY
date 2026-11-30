// Template-only Devanagari read-back (no LLM). Max 120 chars. Never says "सब ठीक है".
import type { RecordFields, VisitType } from "./types";
import { schemaFor } from "./schemas";

export const READBACK_MAX = 120;
const SUFFIX = " कुछ जाँच बाक़ी है।";

function num(v: unknown): string | null {
  return typeof v === "number" ? String(Math.round(v * 10) / 10) : null;
}

export function hasUnresolvedDanger(
  fields: RecordFields,
  type: VisitType,
  cannotCheck: string[] = [],
): boolean {
  if (cannotCheck.length) return true;
  return schemaFor(type).fields.some((d) => {
    if (!d.required || !d.dangerRelevant) return false;
    const f = fields[d.id];
    return !f || f.value === null || f.status !== "ok";
  });
}

export function buildReadback(
  name: string,
  fields: RecordFields,
  type: VisitType,
  cannotCheck: string[] = [],
): string {
  const parts: string[] = [name || "लाभार्थी"];
  if (type === "HBNC") {
    const n = num(fields.age_days?.value) ?? num(fields.baby_age_days_spoken?.value);
    if (n) parts.push(`${n} दिन`);
    const w = num(fields.weight_kg?.value);
    if (w) parts.push(`वज़न ${w} किलो`);
    const t = num(fields.temperature_c?.value);
    if (t) parts.push(`तापमान ${t} डिग्री`);
  } else {
    const m = num(fields.gestation_months?.value);
    if (m) parts.push(`${m} महीने`);
    const s = num(fields.bp_systolic?.value);
    const d = num(fields.bp_diastolic?.value);
    if (s && d) parts.push(`बीपी ${s}/${d}`);
  }
  const suffix = hasUnresolvedDanger(fields, type, cannotCheck) ? SUFFIX : "";
  let text = `${parts.join(", ")}। यह सही है?${suffix}`;
  if (text.length > READBACK_MAX) text = `${parts[0]}। यह सही है?${suffix}`;
  if (text.length > READBACK_MAX) text = text.slice(0, READBACK_MAX);
  return text.replace(/सब ठीक/g, "");
}
