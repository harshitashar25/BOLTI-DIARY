"use client";
import { useEffect, useState } from "react";
import type { ExtractedFields, VisitType } from "@/lib/core/types";
import { spokenFields } from "@/lib/core/schemas";

export interface Health {
  ok: boolean;
  version: string;
  keys: { sarvam: boolean; llm: boolean; whisper: boolean };
}

let healthCache: Health | null = null;
export async function getHealth(force = false): Promise<Health | null> {
  if (healthCache && !force) return healthCache;
  try {
    const r = await fetch("/api/health", { cache: "no-store" });
    healthCache = (await r.json()) as Health;
    return healthCache;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

async function errOf(r: Response): Promise<ApiError> {
  try {
    const j = (await r.json()) as { error?: string };
    return new ApiError(j.error ?? "upstream_error", r.status);
  } catch {
    return new ApiError("upstream_error", r.status);
  }
}

export async function transcribeWav(
  wav: Blob,
  allowOverseas: boolean,
): Promise<{ transcript: string; provider: string; durationSec: number }> {
  if (!navigator.onLine) throw new ApiError("offline", 0);
  const fd = new FormData();
  fd.append("audio", wav, "visit.wav");
  let r: Response;
  try {
    r = await fetch("/api/transcribe", {
      method: "POST",
      body: fd,
      headers: { "x-allow-overseas": allowOverseas ? "1" : "0" },
    });
  } catch {
    throw new ApiError("offline", 0);
  }
  if (!r.ok) throw await errOf(r);
  return r.json();
}

export async function extractFields(
  transcript: string,
  visitType: VisitType,
): Promise<{ fields: ExtractedFields; provider: string }> {
  const fields = spokenFields(visitType).map((f) => ({
    id: f.id,
    labelEn: f.labelEn,
    type: f.type,
    unit: f.unit,
    enum: f.enum,
  }));
  let r: Response;
  try {
    r = await fetch("/api/extract", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transcript, visitType, fields }),
    });
  } catch {
    throw new ApiError("offline", 0);
  }
  if (!r.ok) throw await errOf(r);
  return r.json();
}

/** true once /api/health confirms a Sarvam key (live mode); null while unknown. */
export function useLiveMode(): boolean | null {
  const [live, setLive] = useState<boolean | null>(healthCache ? healthCache.keys.sarvam : null);
  useEffect(() => {
    let on = true;
    void getHealth().then((h) => on && setLive(!!h?.keys.sarvam));
    return () => {
      on = false;
    };
  }, []);
  return live;
}
