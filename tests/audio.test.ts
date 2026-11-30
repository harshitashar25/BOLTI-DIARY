import { describe, it, expect } from "vitest";
import { qualityGate } from "@/lib/audio/quality";
import { splitPcm } from "@/lib/audio/chunk";
import { encodeWav, wavDurationSec } from "@/lib/audio/wav";
import { analysePcm, VadTracker, vadThreshold } from "@/lib/audio/vad";

describe("audio (pure parts)", () => {
  it("quality gate", () => {
    expect(qualityGate({ speechSec: 1.4, meanRms: 0.009, clipRatio: 0 }).ok).toBe(false);
    expect(qualityGate({ speechSec: 5, meanRms: 0.05, clipRatio: 0.31 }).reasons).toEqual(["clipped"]);
    expect(qualityGate({ speechSec: 5, meanRms: 0.05, clipRatio: 0 }, "haan ward uuu").reasons).toEqual([
      "few_words",
    ]);
    expect(qualityGate({ speechSec: 5, meanRms: 0.05, clipRatio: 0 }, "ek do teen char paanch").ok).toBe(
      true,
    );
  });
  it("wav header/duration", () => {
    const b = encodeWav(new Float32Array(16000), 16000);
    expect(b.byteLength).toBe(44 + 32000);
    expect(wavDurationSec(b.byteLength)).toBe(1);
  });
  it("splits long audio at a quiet point before 28 s", () => {
    const sr = 1000;
    const pcm = new Float32Array(60 * sr).map((_, i) => (Math.floor(i / sr) === 25 ? 0 : 0.3 * Math.sin(i)));
    const parts = splitPcm(pcm, sr, 28);
    expect(parts.length).toBe(3);
    expect(parts[0].length).toBeGreaterThanOrEqual(25 * sr);
    expect(parts[0].length).toBeLessThanOrEqual(26 * sr);
    expect(parts.reduce((s, p) => s + p.length, 0)).toBe(pcm.length);
  });
  it("VAD auto-stops after 2 s silence following 1 s speech", () => {
    expect(vadThreshold([0.001, 0.002, 0.001])).toBe(0.01);
    const v = new VadTracker();
    for (let i = 0; i < 6; i++) expect(v.push(0.001)).toBe("continue");
    for (let i = 0; i < 20; i++) v.push(0.1);
    let r = "continue";
    for (let i = 0; i < 40; i++) r = v.push(0.001);
    expect(r).toBe("stop");
  });
  it("analysePcm metrics", () => {
    const sr = 16000;
    const pcm = new Float32Array(3 * sr).map((_, i) => (i > sr / 2 ? 0.2 * Math.sin(i / 5) : 0));
    const m = analysePcm(pcm, sr);
    expect(m.durationSec).toBe(3);
    expect(m.speechSec).toBeGreaterThan(2);
    expect(m.clipRatio).toBe(0);
  });
});
