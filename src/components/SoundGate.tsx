"use client";
import { useEffect, useState } from "react";
import { onPlaybackBlocked, retryBlocked } from "@/lib/audio/play";

/** Pulsing "🔊 सुनिए" button shown when the browser blocked autoplay. */
export function SoundGate() {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const off = onPlaybackBlocked(setBlocked);
    return () => {
      off();
    };
  }, []);
  if (!blocked) return null;
  return (
    <button
      onClick={() => void retryBlocked()}
      className="btn-primary fixed bottom-6 right-4 z-40 animate-pulse shadow-xl no-print"
    >
      🔊 सुनिए
    </button>
  );
}
