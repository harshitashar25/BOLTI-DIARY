"use client";
import { useRouter } from "next/navigation";
import { Sheet } from "./Sheet";
import { DEMO_CLIPS, CLIP_BLURB } from "@/lib/client/demo";
import { unlockAudio } from "@/lib/audio/play";

export function DemoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  return (
    <Sheet open={open} onClose={onClose} title="DEMO MODE – क्लिप चुनिए">
      <p className="mb-3 text-sm text-gray-600">
        बिना माइक, बिना इंटरनेट, बिना key चलता है। पूरा वही रास्ता: सवाल → अलर्ट → पढ़कर सुनाना → सेव।
      </p>
      <ul className="grid gap-2">
        {DEMO_CLIPS.map((c) => (
          <li key={c.id}>
            <button
              className="btn-outline w-full flex-col items-start py-2 text-left"
              onClick={() => {
                void unlockAudio();
                onClose();
                router.push(`/listen?demo=${encodeURIComponent(c.id)}`);
              }}
            >
              <span className="font-bold">{c.title}</span>
              <span className="text-sm font-normal text-gray-600">{CLIP_BLURB[c.id]}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-gray-500">Clips are scripted – not captured (marked in each record).</p>
    </Sheet>
  );
}
