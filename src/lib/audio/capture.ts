"use client";
// Mic capture: MediaRecorder + AnalyserNode for VAD, then OfflineAudioContext → 16 kHz mono WAV.
import { VadTracker, rms, analysePcm, FRAME_MS } from "./vad";
import { encodeWav } from "./wav";
import type { AudioMetrics } from "./quality";
import { getAudioContext } from "./play";

export const TARGET_SR = 16000;

export interface Recording {
  wav: Blob;
  pcm: Float32Array;
  metrics: AudioMetrics;
}

export interface CaptureHandle {
  analyser: AnalyserNode;
  stop: () => Promise<Recording>;
  cancel: () => void;
}

function pickMime(): string | undefined {
  const MR = (globalThis as unknown as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder;
  if (!MR) return undefined;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"])
    if (MR.isTypeSupported?.(m)) return m;
  return undefined;
}

export async function toMono16k(blob: Blob): Promise<Float32Array> {
  const ctx = getAudioContext();
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const len = Math.max(1, Math.ceil(buf.duration * TARGET_SR));
  const off = new OfflineAudioContext(1, len, TARGET_SR);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination); // down-mixes to mono
  src.start();
  const rendered = await off.startRendering();
  return rendered.getChannelData(0).slice();
}

export async function startCapture(opts: {
  onAutoStop: () => void;
  maxSec?: number;
}): Promise<CaptureHandle> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("mic_unavailable");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
  });
  const ctx = getAudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start(250);

  const vad = new VadTracker(2, 1, opts.maxSec ?? 90);
  const buf = new Float32Array(analyser.fftSize);
  let stopped = false;
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    if (vad.push(rms(buf)) === "stop" && !stopped) opts.onAutoStop();
  }, FRAME_MS);

  const cleanup = () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    try {
      source.disconnect();
    } catch {
      /* ignore */
    }
  };

  return {
    analyser,
    cancel: () => {
      stopped = true;
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
      cleanup();
    },
    stop: () =>
      new Promise<Recording>((resolve, reject) => {
        if (stopped) return reject(new Error("already_stopped"));
        stopped = true;
        rec.onstop = async () => {
          cleanup();
          try {
            const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
            const pcm = await toMono16k(blob);
            resolve({
              pcm,
              wav: new Blob([encodeWav(pcm, TARGET_SR)], { type: "audio/wav" }),
              metrics: analysePcm(pcm, TARGET_SR),
            });
          } catch (e) {
            reject(e);
          }
        };
        rec.stop();
      }),
  };
}
