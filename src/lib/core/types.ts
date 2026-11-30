// Shared types for the pure core. No browser, no env, no fetch.
export type VisitType = "HBNC" | "ANC";
export type FieldValue = number | string | boolean | null;
export type FieldType = "number" | "enum" | "boolean" | "string";

export interface FieldDef {
  id: string;
  labelHi: string;
  labelEn: string;
  type: FieldType;
  unit?: string;
  range?: [number, number];
  enum?: string[];
  required: boolean;
  spoken: boolean;
  askId?: string;
  priority?: number;
  sweep?: boolean;
  dangerRelevant?: boolean;
}

export interface DerivedDef {
  id: string;
  labelHi: string;
  labelEn: string;
}

export interface RegisterSchema {
  type: VisitType;
  titleHi: string;
  titleEn: string;
  fields: FieldDef[];
  derived: DerivedDef[];
}

export interface ExtractedField {
  value: FieldValue;
  confidence: number;
  evidence: string | null;
}
export type ExtractedFields = Record<string, ExtractedField>;

export type FieldSource = "speech" | "derived" | "manual" | "followup";
export type FieldStatus = "ok" | "needs_confirmation" | "missing";

export interface RecordField {
  value: FieldValue;
  confidence: number;
  evidence: string | null;
  source: FieldSource;
  status: FieldStatus;
  flags: string[];
  suggestion?: number;
  questionId?: string;
}
export type RecordFields = Record<string, RecordField>;

export interface EditLogEntry {
  fieldId: string;
  from: FieldValue;
  to: FieldValue;
  reason: "manual" | "q_unit" | "chip";
  at: string;
}

export type Role = "newborn" | "pregnant" | "mother" | "other";

export interface Member {
  id: string;
  name: string;
  nameHi?: string;
  aliases: string[];
  relation: string;
  role: Role;
  dob?: string;
  birthWeightKg?: number;
  motherId?: string;
  gestationMonthsAtSeed?: number;
}

export interface Household {
  id: string;
  headName: string;
  headNameHi?: string;
  ward: number;
  village: string;
  phone?: string;
  members: Member[];
}

export interface Beneficiary {
  id: string;
  householdId: string;
  role: Role;
  displayName: string;
  displayNameHi: string;
  /** Short label used in disambiguation, e.g. "सुनीता कुमारी – वार्ड 3" */
  labelHi: string;
  aliases: string[];
  ward: number;
  village: string;
  motherName?: string;
  motherNameHi?: string;
  dob?: string;
  birthWeightKg?: number;
  gestationMonthsAtSeed?: number;
  nextDueDate?: string;
  nextDueType?: VisitType;
}

export interface Asha {
  id: string;
  name: string;
  nameHi: string;
  village: string;
}

export interface Disagreement {
  fieldId: string;
  heuristicValue: FieldValue;
  llmValue: FieldValue;
  evidence: string | null;
}

export type RuleOp = "==" | "!=" | ">" | ">=" | "<" | "<=" | "in" | "exists";
export interface RuleLeaf {
  field: string;
  op: RuleOp;
  value?: FieldValue | FieldValue[];
}
export type RuleCondition = RuleLeaf | { any: RuleCondition[] } | { all: RuleCondition[] };

export interface Rule {
  id: string;
  applies: VisitType;
  severity: "red" | "amber";
  priority: number;
  condition: RuleCondition;
  messageHi: string;
  messageEn: string;
  action: string;
  audioId?: string;
}

export interface RuleHit {
  ruleId: string;
  severity: "red" | "amber";
  priority: number;
  messageHi: string;
  messageEn: string;
  action: string;
  audioId?: string;
}

export interface FollowupItem {
  questionId: string;
  fieldIds: string[];
  kind: "number" | "yesno" | "enum" | "sweep" | "unit" | "bp";
  reason: "missing" | "needs_confirmation" | "disagreement" | "unit";
}

export interface ResolveResult {
  beneficiaryId: string | null;
  ambiguity: { beneficiaryId: string; labelHi: string; score: number }[];
  ward: number | null;
  scores?: { beneficiaryId: string; nameScore: number; score: number }[];
}
