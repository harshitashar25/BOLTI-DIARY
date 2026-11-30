// Split long recordings at the quietest 100 ms window in the last 5 s before each 28 s boundary (pure).
import { rms } from "./vad";

export function splitPcm(pcm: Float32Array, sampleRate: number, maxSec = 28): Float32Array[] {
  const max = Math.floor(maxSec * sampleRate);
  if (pcm.length <= max) return [pcm];
  const win = Math.floor(0.1 * sampleRate);
  const look = Math.floor(5 * sampleRate);
  const out: Float32Array[] = [];
  let start = 0;
  while (pcm.length - start > max) {
    const boundary = start + max;
    let best = boundary;
    let bestRms = Infinity;
    for (let s = boundary - look; s + win <= boundary; s += Math.floor(win / 2)) {
      if (s <= start) continue;
      const r = rms(pcm, s, s + win);
      if (r < bestRms) {
        bestRms = r;
        best = s + Math.floor(win / 2);
      }
    }
    out.push(pcm.subarray(start, best));
    start = best;
  }
  out.push(pcm.subarray(start));
  return out;
}
