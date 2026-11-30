import type { ExtractedFields } from "./types";
import type { AudioMetrics } from "../audio/quality";

export interface DemoClip {
  id: string;
  title: string;
  source: string;
  transcriptRaw: string;
  audioMetrics: AudioMetrics;
  extraction: { fields: ExtractedFields };
  followups: { fieldId: string; answerTranscript: string }[];
  disambiguation?: { autoPickBeneficiaryId: string; afterMs: number };
  expected: {
    red?: string[];
    amber?: string[];
    followupCount?: number;
    followupOrder?: string[];
    fieldValues?: Record<string, unknown>;
    ambiguity?: string[];
    qualityGate?: "fail";
    repromptCount?: number;
  };
}

export const DEMO_CLIP_IDS = ["clipA", "clipA-short", "clipA2", "clipB", "clipC"] as const;
