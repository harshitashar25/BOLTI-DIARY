// CSV export: UTF-8 BOM, CRLF, RFC-4180 escaping, HBNC register column order.
export const HBNC_COLUMNS = [
  "recordId",
  "visitDate",
  "visitTime",
  "ashaId",
  "ashaName",
  "village",
  "ward",
  "motherName",
  "babyName",
  "babyDob",
  "age_days",
  "visit_number",
  "birth_weight_kg",
  "weight_kg",
  "temperature_c",
  "body_warm_to_touch",
  "feeding_status",
  "breastfed_exclusively",
  "fast_breathing",
  "chest_indrawing",
  "convulsions",
  "lethargy_or_limp",
  "yellow_palms_soles",
  "umbilical_pus_redness",
  "cord_care_advised",
  "mother_health_concern",
  "asha_remarks",
  "alerts",
  "next_due_date",
  "status",
  "sttProvider",
];

export const ANC_COLUMNS = [
  "recordId",
  "visitDate",
  "ashaId",
  "ashaName",
  "village",
  "ward",
  "womanName",
  "gestation_months",
  "gestation_weeks_range",
  "trimester",
  "bp_systolic",
  "bp_diastolic",
  "weight_kg_mother",
  "severe_headache",
  "blurred_vision",
  "vaginal_bleeding",
  "swelling_face_hands",
  "fetal_movement",
  "iron_folic_taking",
  "hb_value",
  "asha_remarks",
  "alerts",
  "nextDueDate",
  "status",
  "sttProvider",
];

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = Array.isArray(v) ? v.join("; ") : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const lines = [columns.map(csvCell).join(",")];
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c])).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
