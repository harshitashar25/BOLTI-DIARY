// Deterministic danger-sign rules. The AI never decides safety.
import rulesJson from "../../../rules/rules.json";
import type { FieldValue, RecordFields, Rule, RuleCondition, RuleHit, RuleLeaf, VisitType } from "./types";
import { fieldDef, SWEEP_FIELDS } from "./schemas";

export const RULES_VERSION: string = (rulesJson as { rulesVersion: string }).rulesVersion;
export const RULES_DISCLAIMER: string = (rulesJson as { disclaimer: string }).disclaimer;
export const RULES: Rule[] = (rulesJson as unknown as { rules: Rule[] }).rules;

export function isUsable(fields: RecordFields, id: string, type: VisitType): boolean {
  const f = fields[id];
  if (!f) return false;
  if (id === "birth_weight_kg" && f.source === "derived") return true;
  if (f.status === "ok") return true;
  const def = fieldDef(type, id);
  return (
    !!def &&
    def.spoken &&
    def.type === "boolean" &&
    f.value === true &&
    f.confidence >= 0.7 &&
    !f.flags.includes("contradiction")
  );
}

function cmp(a: FieldValue, op: RuleLeaf["op"], b: RuleLeaf["value"]): boolean {
  switch (op) {
    case "exists":
      return a !== null && a !== undefined;
    case "==":
      return a === b;
    case "!=":
      return a !== b;
    case "in":
      return Array.isArray(b) && b.includes(a as never);
  }
  if (typeof a !== "number" || typeof b !== "number") return false;
  switch (op) {
    case ">":
      return a > b;
    case ">=":
      return a >= b;
    case "<":
      return a < b;
    case "<=":
      return a <= b;
  }
  return false;
}

function evalCond(c: RuleCondition, fields: RecordFields, type: VisitType, unchecked: Set<string>): boolean {
  if ("any" in c) {
    const rs = c.any.map((x) => evalCond(x, fields, type, unchecked)); // evaluate every leaf
    return rs.some(Boolean);
  }
  if ("all" in c) {
    const rs = c.all.map((x) => evalCond(x, fields, type, unchecked));
    return rs.every(Boolean);
  }
  if (!isUsable(fields, c.field, type)) {
    unchecked.add(c.field);
    return false;
  }
  const v = fields[c.field]?.value ?? null;
  if (v === null) return false;
  return cmp(v, c.op, c.value);
}

export interface RulesResult {
  hits: RuleHit[];
  cannotCheck: string[];
}

export function evaluateRules(
  fields: RecordFields,
  type: VisitType,
  opts: { acked?: string[] } = {},
): RulesResult {
  const acked = new Set(opts.acked ?? []);
  const hits: RuleHit[] = [];
  const cannot = new Set<string>();
  for (const r of RULES) {
    if (r.applies !== type) continue;
    const unchecked = new Set<string>();
    const fired = evalCond(r.condition, fields, type, unchecked);
    if (fired) {
      if (!acked.has(r.id))
        hits.push({
          ruleId: r.id,
          severity: r.severity,
          priority: r.priority,
          messageHi: r.messageHi,
          messageEn: r.messageEn,
          action: r.action,
          audioId: r.audioId,
        });
    } else unchecked.forEach((u) => cannot.add(u));
  }
  hits.sort(
    (a, b) => b.priority - a.priority || (a.severity === b.severity ? 0 : a.severity === "red" ? -1 : 1),
  );
  const cannotCheck = [...cannot].filter((id) => {
    const def = fieldDef(type, id);
    return !!def && (def.required || (type === "HBNC" && SWEEP_FIELDS.includes(id)));
  });
  return { hits, cannotCheck };
}

export const redHits = (h: RuleHit[]) => h.filter((x) => x.severity === "red");
export const amberHits = (h: RuleHit[]) => h.filter((x) => x.severity === "amber");
