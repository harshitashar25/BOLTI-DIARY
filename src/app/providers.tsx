"use client";
import { useEffect } from "react";
import { initQueue } from "@/lib/client/queue";
import { ensureSeed } from "@/lib/client/seed";
import { unlockAudio } from "@/lib/audio/play";
import { SoundGate } from "@/components/SoundGate";

export default function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void ensureSeed().catch(() => undefined);
    const stopQueue = initQueue();
    const unlock = () => void unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => {
      stopQueue();
      window.removeEventListener("pointerdown", unlock);
    };
  }, []);
  return (
    <>
      {children}
      <SoundGate />
    </>
  );
}
