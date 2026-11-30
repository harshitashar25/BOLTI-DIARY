"use client";
import { db } from "./db";

export type SettingKey = "consent" | "overseas" | "consentBannerDismissed" | "seededFor";

export async function getSetting<T>(key: SettingKey, fallback: T): Promise<T> {
  const r = await db().settings.get(key);
  return r ? (r.value as T) : fallback;
}

export async function setSetting(key: SettingKey, value: unknown) {
  await db().settings.put({ key, value });
}
