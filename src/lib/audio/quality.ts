// Quality gate (pure). Metrics come from the VAD/capture step or a demo clip.
export interface AudioMetrics {
  durationSec: number;
  speechSec: number;
  meanRms: number;
  clipRatio: number;
}

export type QualityReason = "too_short" | "too_quiet" | "clipped" | "few_words";

export function qualityGate(
  m: Partial<AudioMetrics>,
  transcript?: string,
): { ok: boolean; reasons: QualityReason[] } {
  const reasons: QualityReason[] = [];
  if ((m.speechSec ?? 0) < 2) reasons.push("too_short");
  if ((m.meanRms ?? 0) < 0.015) reasons.push("too_quiet");
  if ((m.clipRatio ?? 0) > 0.3) reasons.push("clipped");
  if (transcript !== undefined) {
    const words = transcript.split(/[\s,.…]+/).filter((w) => w.length > 0);
    if (words.length < 5) reasons.push("few_words");
  }
  return { ok: reasons.length === 0, reasons };
}

export const MAX_REPROMPTS = 2;
