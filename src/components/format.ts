import type { FieldDef, FieldValue, RecordField } from "@/lib/core/types";
import { ENUM_HI } from "@/lib/i18n/hi";

export function fmtValue(v: FieldValue, def?: Pick<FieldDef, "type" | "unit">): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "हाँ (yes)" : "नहीं (no)";
  if (def?.type === "enum") return `${ENUM_HI[String(v)] ?? v}`;
  if (typeof v === "number") return `${Math.round(v * 100) / 100}${def?.unit ? ` ${def.unit}` : ""}`;
  return String(v);
}

export function statusLabel(f: RecordField | undefined): { text: string; cls: string; dot: string } {
  if (!f || f.status === "missing") return { text: "बाक़ी", cls: "text-gray-500", dot: "bg-gray-300" };
  if (f.status === "needs_confirmation") return { text: "जाँचें", cls: "text-amber-700", dot: "bg-warn" };
  return { text: "ठीक", cls: "text-brand", dot: "bg-brand" };
}

export function sourceIcon(f: RecordField | undefined): { icon: string; label: string } {
  switch (f?.source) {
    case "derived":
      return { icon: "⚙", label: "derived" };
    case "manual":
      return { icon: "✍", label: "manual" };
    case "followup":
      return { icon: "🎤", label: "सवाल का जवाब" };
    default:
      return { icon: "🎤", label: "spoken" };
  }
}

export function providerBadge(sttProvider: string, demo: boolean): string {
  if (demo) return "Demo replay";
  if (sttProvider === "sarvam") return "Sarvam";
  if (sttProvider === "whisper-fallback") return "Fallback STT (overseas)";
  if (sttProvider === "manual") return "Manual";
  if (sttProvider === "browser") return "Browser STT (Chrome, demo)";
  return sttProvider;
}
