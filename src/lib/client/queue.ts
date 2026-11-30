"use client";
// Offline queue for recordings that could not be transcribed yet.
import { db, logDebug, type PendingAudioRow } from "./db";
import { uid } from "@/lib/core/uid";
import { transcribeWav, ApiError } from "./api";
import { createVisit, extractOrHeuristic } from "./runVisit";
import { getSetting } from "./settings";

const MAX_BACKOFF_S = 300;
let draining = false;
let started = false;

export function backoffSec(attempts: number): number {
  return Math.min(MAX_BACKOFF_S, 2 ** Math.max(1, attempts));
}

export async function enqueueAudio(
  blob: Blob,
  context: PendingAudioRow["context"],
  lastError: string | null = null,
) {
  const row: PendingAudioRow = {
    id: uid("pa"),
    blob,
    mime: blob.type || "audio/wav",
    createdAt: Date.now(),
    attempts: 0,
    lastError,
    nextAttemptAt: Date.now() + 2000,
    context,
  };
  await db().pendingAudio.put(row);
  return row;
}

/** Items still waiting for a transcript. */
export async function waitingCount(): Promise<number> {
  const all = await db().pendingAudio.toArray();
  return all.filter((a) => a.context.kind === "visit" && !a.context.visitId).length;
}

export async function drainQueue() {
  if (draining || !navigator.onLine) return;
  draining = true;
  try {
    const d = db();
    const now = Date.now();
    const due = (await d.pendingAudio.toArray()).filter(
      (a) => a.context.kind === "visit" && !a.context.visitId && a.nextAttemptAt <= now,
    );
    const overseas = await getSetting<boolean>("overseas", false);
    for (const item of due) {
      try {
        const t = await transcribeWav(item.blob, overseas);
        const ex = await extractOrHeuristic(t.transcript, null);
        const v = await createVisit({
          transcript: t.transcript,
          extraction: ex.extraction,
          extractor: ex.extractor,
          sttProvider: t.provider,
          durationSec: t.durationSec,
          repromptCount: item.context.repromptCount ?? 0,
        });
        await d.visits.update(v.id, { status: "pending" });
        // Keep the blob until the record is confirmed; just link it.
        await d.pendingAudio.update(item.id, {
          context: { ...item.context, visitId: v.id },
          lastError: null,
        });
        await logDebug("queue_processed");
      } catch (e) {
        const attempts = item.attempts + 1;
        await d.pendingAudio.update(item.id, {
          attempts,
          lastError: e instanceof ApiError ? e.code : "error",
          nextAttemptAt: Date.now() + backoffSec(attempts) * 1000,
        });
        if (e instanceof ApiError && e.code === "offline") break;
      }
    }
  } finally {
    draining = false;
  }
}

/** Called only from providers.tsx useEffect. Returns a cleanup function. */
export function initQueue(): () => void {
  if (started) return () => undefined;
  started = true;
  const onOnline = () => void drainQueue();
  const onVis = () => document.visibilityState === "visible" && void drainQueue();
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVis);
  const timer = setInterval(() => void drainQueue(), 30_000);
  void drainQueue();
  return () => {
    started = false;
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVis);
    clearInterval(timer);
  };
}
