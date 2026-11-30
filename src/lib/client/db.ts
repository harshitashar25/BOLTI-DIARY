"use client";
import Dexie, { type Table } from "dexie";
import type {
  Beneficiary,
  Disagreement,
  EditLogEntry,
  ExtractedFields,
  Household,
  RecordFields,
  RuleHit,
  VisitType,
} from "@/lib/core/types";
import type { VisitState, Extractor } from "@/lib/core/pipeline";
import type { DueItem } from "@/lib/core/seedData";

export type VisitStatus = "draft" | "pending" | "confirmed";

export interface VisitRow {
  id: string;
  type: VisitType;
  beneficiaryId: string | null;
  transcriptRaw: string;
  transcriptNorm: string;
  sttProvider: string;
  durationSec: number;
  repromptCount: number;
  followupCount: number;
  disagreements: Disagreement[];
  flags: string[];
  cannotCheck: string[];
  fields: RecordFields;
  editLog: EditLogEntry[];
  hits: RuleHit[];
  status: VisitStatus;
  demoReplay: boolean;
  demoClipId?: string;
  extractor: Extractor;
  extraction: ExtractedFields | null;
  state: VisitState;
  alertedRuleIds: string[];
  createdAt: number;
  confirmedAt?: number;
}

export interface AlertRow {
  id: string;
  visitId: string;
  beneficiaryId: string | null;
  ruleId: string;
  severity: "red" | "amber";
  messageHi: string;
  createdAt: number;
  acknowledged: boolean;
  acknowledgedAt?: number;
}

export interface ReferralRow {
  id: string;
  visitId: string;
  beneficiaryId: string | null;
  ruleId: string;
  reason: string;
  facilityHint: string;
  createdAt: number;
  status: "logged" | "acknowledged";
}

export interface PendingAudioRow {
  id: string;
  blob: Blob;
  mime: string;
  createdAt: number;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: number;
  context: { visitId?: string; durationSec?: number; kind: "visit" | "kept"; repromptCount?: number };
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export interface DebugRow {
  id?: number;
  ts: number;
  event: string;
  detail?: string;
}

class BoltiDB extends Dexie {
  households!: Table<Household, string>;
  beneficiaries!: Table<Beneficiary, string>;
  visits!: Table<VisitRow, string>;
  alerts!: Table<AlertRow, string>;
  referrals!: Table<ReferralRow, string>;
  dueList!: Table<DueItem, string>;
  pendingAudio!: Table<PendingAudioRow, string>;
  settings!: Table<SettingRow, string>;
  debugLog!: Table<DebugRow, number>;

  constructor() {
    super("bolti-diary");
    this.version(1).stores({
      households: "id, ward",
      beneficiaries: "id, householdId, role",
      visits: "id, beneficiaryId, status, createdAt, type",
      alerts: "id, visitId, severity",
      referrals: "id, visitId",
      dueList: "id, date, beneficiaryId",
      pendingAudio: "id, createdAt, nextAttemptAt",
      settings: "key",
      debugLog: "++id, ts",
    });
  }
}

let _db: BoltiDB | null = null;
export function db(): BoltiDB {
  if (!_db) _db = new BoltiDB();
  return _db;
}

/** Ring buffer of 200 rows. Never personal data: event names and codes only. */
export async function logDebug(event: string, detail?: string) {
  try {
    const d = db();
    await d.debugLog.add({ ts: Date.now(), event, detail });
    const n = await d.debugLog.count();
    if (n > 200) {
      const old = await d.debugLog
        .orderBy("id")
        .limit(n - 200)
        .primaryKeys();
      await d.debugLog.bulkDelete(old as number[]);
    }
  } catch {
    /* ignore */
  }
}
