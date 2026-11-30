// Energy VAD on 50 ms frames (pure).
import type { AudioMetrics } from "./quality";

export const FRAME_MS = 50;

export function rms(x: Float32Array | number[], start = 0, end = x.length): number {
  let s = 0;
  const n = Math.max(1, end - start);
  for (let i = start; i < end; i++) s += x[i] * x[i];
  return Math.sqrt(s / n);
}

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** max(0.01, 3 × median RMS of the first 300 ms). */
export function vadThreshold(first300msFrameRms: number[]): number {
  return Math.max(0.01, 3 * median(first300msFrameRms));
}

/** Streaming auto-stop: 2.0 s silence after ≥ 1 s of speech; hard stop at maxSec. */
export class VadTracker {
  private frames: number[] = [];
  threshold = 0.01;
  speechFrames = 0;
  silentRun = 0;
  totalFrames = 0;
  constructor(
    private silenceStopSec = 2,
    private minSpeechSec = 1,
    private maxSec = 90,
  ) {}
  /** returns "stop" when recording should end */
  push(frameRms: number): "continue" | "stop" {
    this.totalFrames++;
    if (this.frames.length < 300 / FRAME_MS) {
      this.frames.push(frameRms);
      this.threshold = vadThreshold(this.frames);
    }
    if (frameRms >= this.threshold) {
      this.speechFrames++;
      this.silentRun = 0;
    } else this.silentRun++;
    const f = 1000 / FRAME_MS;
    if (this.totalFrames >= this.maxSec * f) return "stop";
    if (this.speechFrames >= this.minSpeechSec * f && this.silentRun >= this.silenceStopSec * f)
      return "stop";
    return "continue";
  }
}

/** Metrics over decoded mono PCM. */
export function analysePcm(pcm: Float32Array, sampleRate: number): AudioMetrics {
  const fl = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000));
  const frames: number[] = [];
  for (let i = 0; i + fl <= pcm.length; i += fl) frames.push(rms(pcm, i, i + fl));
  const th = vadThreshold(frames.slice(0, 300 / FRAME_MS));
  const speech = frames.filter((r) => r >= th);
  let clipped = 0;
  for (let i = 0; i < pcm.length; i++) if (Math.abs(pcm[i]) > 0.98) clipped++;
  return {
    durationSec: pcm.length / sampleRate,
    speechSec: (speech.length * FRAME_MS) / 1000,
    meanRms: speech.length ? speech.reduce((a, b) => a + b, 0) / speech.length : 0,
    clipRatio: pcm.length ? clipped / pcm.length : 0,
  };
}
