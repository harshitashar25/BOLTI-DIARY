import type { FieldValue, RecordField, RecordFields } from "@/lib/core/types";

export const ok = (value: FieldValue, extra: Partial<RecordField> = {}): RecordField => ({
  value,
  confidence: 0.95,
  evidence: "x",
  source: "speech",
  status: value === null ? "missing" : "ok",
  flags: [],
  ...extra,
});
export const derived = (value: FieldValue): RecordField => ({
  value,
  confidence: 1,
  evidence: null,
  source: "derived",
  status: "ok",
  flags: [],
});
export const rec = (o: Record<string, FieldValue>, bw: number | null = 3.0): RecordFields => {
  const r: RecordFields = { birth_weight_kg: derived(bw) };
  for (const [k, v] of Object.entries(o)) r[k] = ok(v);
  return r;
};
