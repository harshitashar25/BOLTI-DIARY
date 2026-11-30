"use client";
import { db } from "./db";
import { buildSeed } from "@/lib/core/seedData";
import { localDate } from "@/lib/core/dates";

export function todayStr(): string {
  return localDate(new Date());
}

export async function ensureSeed(): Promise<void> {
  const d = db();
  if ((await d.households.count()) > 0) return;
  await writeSeed();
}

async function writeSeed() {
  const d = db();
  const today = todayStr();
  const s = buildSeed(today);
  await d.transaction("rw", [d.households, d.beneficiaries, d.dueList, d.settings], async () => {
    await d.households.bulkPut(s.households);
    await d.beneficiaries.bulkPut(s.beneficiaries);
    await d.dueList.bulkPut(s.dueList);
    await d.settings.put({ key: "seededFor", value: today });
  });
}

/** Reset demo data: wipes records and re-seeds relative to today. Keeps consent. */
export async function resetDemoData() {
  const d = db();
  await d.transaction(
    "rw",
    [d.households, d.beneficiaries, d.visits, d.alerts, d.referrals, d.dueList, d.pendingAudio, d.debugLog],
    async () => {
      await Promise.all([
        d.households.clear(),
        d.beneficiaries.clear(),
        d.visits.clear(),
        d.alerts.clear(),
        d.referrals.clear(),
        d.dueList.clear(),
        d.pendingAudio.clear(),
        d.debugLog.clear(),
      ]);
    },
  );
  await writeSeed();
}

/** Delete everything, including consent. */
export async function deleteAllData() {
  const d = db();
  d.close();
  await d.delete();
  location.href = "/";
}
