"use client";
import { useEffect } from "react";

export default function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // queue + audio unlock are wired in later milestones
  }, []);
  return <>{children}</>;
}
