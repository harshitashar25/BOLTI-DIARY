"use client";
// One shared AudioContext + one HTMLAudioElement. Pre-generated WAV if present, else speechSynthesis (hi-IN).
import { silentWav } from "./wav";
import { PHRASES } from "@/lib/i18n/hi";

let ctx: AudioContext | null = null;
let el: HTMLAudioElement | null = null;
let unlocked = false;
const exists = new Map<string, boolean>();
const listeners = new Set<(blocked: boolean) => void>();
let lastBlocked: { src?: string; text: string } | null = null;

export function getAudioContext(): AudioContext {
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  return ctx;
}

function audioEl(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.preload = "auto";
  }
  return el;
}

export function onPlaybackBlocked(fn: (blocked: boolean) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function setBlocked(b: boolean) {
  listeners.forEach((f) => f(b));
}

/** Call on the first user tap (mic / demo clip). */
export async function unlockAudio() {
  if (unlocked) return;
  try {
    const c = getAudioContext();
    await c.resume().catch(() => undefined);
    const a = audioEl();
    const url = URL.createObjectURL(new Blob([silentWav(50)], { type: "audio/wav" }));
    a.src = url;
    await a.play().catch(() => undefined);
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
    unlocked = true;
  } catch {
    /* ignore */
  }
}

let manifest: Promise<Set<string>> | null = null;

/** public/audio/manifest.json lists the pre-generated WAVs (written by scripts/make-audio.ts). */
async function hasWav(id: string): Promise<boolean> {
  if (exists.has(id)) return exists.get(id)!;
  if (!manifest) {
    manifest = fetch("/audio/manifest.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((ids: string[]) => new Set(Array.isArray(ids) ? ids : []))
      .catch(() => new Set<string>());
  }
  let ok = (await manifest).has(id);
  if (ok) {
    try {
      const r = await fetch(`/audio/${id}.wav`, { method: "HEAD" });
      ok = r.ok;
    } catch {
      ok = false;
    }
  }
  exists.set(id, ok);
  return ok;
}

function playSrc(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const a = audioEl();
    a.onended = () => resolve(true);
    a.onerror = () => resolve(false);
    a.src = src;
    a.play().then(
      () => setBlocked(false),
      () => {
        lastBlocked = { src, text: "" };
        setBlocked(true);
        resolve(false);
      },
    );
  });
}

function speak(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve(false);
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "hi-IN";
      const v = window.speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith("hi"));
      if (v) u.voice = v;
      u.rate = 0.95;
      let done = false;
      const finish = (ok: boolean) => {
        if (!done) {
          done = true;
          resolve(ok);
        }
      };
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      window.speechSynthesis.speak(u);
      setTimeout(() => finish(true), Math.min(15000, 1500 + text.length * 90));
    } catch {
      resolve(false);
    }
  });
}

export type PlayMode = "wav" | "voice-fallback" | "none";

/** Play a phrase-bank id. Text is always shown on screen by the caller as well. */
export async function playPhrase(id: string, text = PHRASES[id] ?? ""): Promise<PlayMode> {
  if (await hasWav(id)) {
    if (await playSrc(`/audio/${id}.wav`)) return "wav";
  }
  return (await speak(text)) ? "voice-fallback" : "none";
}

/** Speak dynamic Devanagari text (read-back). Uses /api/tts if the key is set, else speechSynthesis. */
export async function playText(text: string, useServerTts: boolean): Promise<PlayMode> {
  if (useServerTts && navigator.onLine) {
    try {
      const r = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 120) }),
      });
      if (r.ok) {
        const url = URL.createObjectURL(await r.blob());
        if (await playSrc(url)) return "wav";
      }
    } catch {
      /* fall through */
    }
  }
  return (await speak(text)) ? "voice-fallback" : "none";
}

export async function retryBlocked() {
  if (lastBlocked?.src) {
    const s = lastBlocked.src;
    lastBlocked = null;
    await playSrc(s);
  }
  setBlocked(false);
}

export function stopAudio() {
  try {
    el?.pause();
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
}
