"use client";
import clipA from "../../../public/demo/clipA.json";
import clipAShort from "../../../public/demo/clipA-short.json";
import clipA2 from "../../../public/demo/clipA2.json";
import clipB from "../../../public/demo/clipB.json";
import clipC from "../../../public/demo/clipC.json";
import type { DemoClip } from "@/lib/core/demoClip";

// Bundled statically so Demo Mode needs no network at all.
export const DEMO_CLIPS: DemoClip[] = [clipA, clipAShort, clipA2, clipB, clipC] as unknown as DemoClip[];

export function getClip(id: string | null | undefined): DemoClip | undefined {
  return DEMO_CLIPS.find((c) => c.id === id);
}

export const CLIP_BLURB: Record<string, string> = {
  clipA: "नवजात, 7 दिन – बुखार (1 सवाल → लाल अलर्ट)",
  "clipA-short": "लक्षण नहीं बताए – 3 सवाल",
  clipA2: "वार्ड नहीं बताया – कौन सी सुनीता?",
  clipB: "गर्भवती, 8 महीने – सब दर्ज, कोई अलर्ट नहीं",
  clipC: "शोर / बहुत छोटा – दोबारा बोलिए",
};
