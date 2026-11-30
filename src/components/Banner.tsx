"use client";
import { SYNTHETIC_BANNER } from "@/lib/i18n/hi";
import { useLiveMode } from "@/lib/client/api";

/** Shown in keyless/demo runs only; hidden once a Sarvam key is configured (live mode). */
export function SyntheticBanner() {
  const live = useLiveMode();
  if (live !== false) return null;
  return (
    <div role="note" className="bg-warn-light px-4 py-1.5 text-center text-sm font-semibold text-amber-900">
      ⚠ {SYNTHETIC_BANNER}
    </div>
  );
}

export function Banner({
  tone = "info",
  children,
  onClose,
}: {
  tone?: "info" | "warn" | "danger" | "ok";
  children: React.ReactNode;
  onClose?: () => void;
}) {
  const cls = {
    info: "bg-sky-50 text-sky-900 ring-sky-200",
    warn: "bg-warn-light text-amber-900 ring-amber-300",
    danger: "bg-danger-light text-red-900 ring-red-300",
    ok: "bg-brand-light text-brand-dark ring-emerald-200",
  }[tone];
  const icon = { info: "ℹ", warn: "⚠", danger: "⛔", ok: "✓" }[tone];
  return (
    <div className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ring-1 ${cls}`}>
      <span aria-hidden>{icon}</span>
      <div className="min-w-0 flex-1 break-words">{children}</div>
      {onClose && (
        <button onClick={onClose} className="-my-2 min-h-tap min-w-tap text-xl font-bold" aria-label="बंद करें">
          ×
        </button>
      )}
    </div>
  );
}
