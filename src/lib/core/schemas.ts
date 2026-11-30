import hbnc from "../../../schemas/hbnc.json";
import anc from "../../../schemas/anc.json";
import type { FieldDef, RegisterSchema, VisitType } from "./types";

export const SCHEMAS: Record<VisitType, RegisterSchema> = {
  HBNC: hbnc as unknown as RegisterSchema,
  ANC: anc as unknown as RegisterSchema,
};

export function schemaFor(t: VisitType): RegisterSchema {
  return SCHEMAS[t];
}

export function fieldDef(t: VisitType, id: string): FieldDef | undefined {
  return SCHEMAS[t].fields.find((f) => f.id === id);
}

export function spokenFields(t: VisitType): FieldDef[] {
  return SCHEMAS[t].fields.filter((f) => f.spoken);
}

export const SWEEP_FIELDS = SCHEMAS.HBNC.fields.filter((f) => f.sweep).map((f) => f.id);
export const DANGER_SIGNS = [
  "convulsions",
  "yellow_palms_soles",
  "umbilical_pus_redness",
  "chest_indrawing",
  "fast_breathing",
  "lethargy_or_limp",
];
export const BP_FIELDS = new Set(["bp_systolic", "bp_diastolic"]);
