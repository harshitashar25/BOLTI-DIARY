"use client";
import { useState } from "react";
import type { FieldDef, FieldValue, RecordField } from "@/lib/core/types";
import { Sheet } from "./Sheet";
import { fmtValue, sourceIcon, providerBadge } from "./format";
import { ENUM_HI } from "@/lib/i18n/hi";

function highlight(text: string, ev: string | null) {
  if (!ev) return <>{text}</>;
  const i = text.toLowerCase().indexOf(ev.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-yellow-200 px-0.5 font-semibold">{text.slice(i, i + ev.length)}</mark>
      {text.slice(i + ev.length)}
    </>
  );
}

export function EvidenceSheet({
  open,
  onClose,
  def,
  field,
  transcriptRaw,
  transcriptNorm,
  sttProvider,
  demo,
  clipSource,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  def?: FieldDef;
  field?: RecordField;
  transcriptRaw: string;
  transcriptNorm: string;
  sttProvider: string;
  demo: boolean;
  clipSource?: string;
  onSave: (v: FieldValue) => void;
}) {
  const [draft, setDraft] = useState<string>("");
  if (!def) return null;
  const ev = field?.evidence ?? null;
  const inRaw = ev ? transcriptRaw.toLowerCase().includes(ev.toLowerCase()) : false;
  const shown =
    ev && !inRaw && transcriptNorm.toLowerCase().includes(ev.toLowerCase()) ? transcriptNorm : transcriptRaw;
  const src = sourceIcon(field);
  const save = (v: FieldValue) => {
    onSave(v);
    setDraft("");
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={`${def.labelHi} · ${def.labelEn}`}>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        <span className="chip bg-brand-light text-brand-dark">{providerBadge(sttProvider, demo)}</span>
        <span className="chip bg-gray-100 text-gray-700">
          {src.icon} {src.label}
        </span>
        {clipSource && <span className="chip bg-gray-100 text-gray-700">source: {clipSource}</span>}
      </div>
      <p className="text-2xl font-bold">{fmtValue(field?.value ?? null, def)}</p>
      {field?.suggestion !== undefined && (
        <p className="mt-1 text-sm text-amber-800">
          शायद फ़ारेनहाइट था – सेल्सियस में लगभग {field.suggestion} °C (अपने-आप नहीं बदला गया)
        </p>
      )}
      {field?.flags?.length ? (
        <p className="mt-1 text-xs text-gray-500">flags: {field.flags.join(", ")}</p>
      ) : null}
      <h3 className="mt-4 text-sm font-semibold text-gray-600">आपने क्या कहा (पूरा ट्रांसक्रिप्ट)</h3>
      <p className="mt-1 rounded-xl bg-gray-50 p-3 leading-relaxed">{highlight(shown, ev)}</p>
      {field?.source === "followup" && ev && (
        <p className="mt-2 text-sm">
          सवाल का जवाब: <mark className="rounded bg-yellow-200 px-1">{ev}</mark>
        </p>
      )}
      {!ev && field?.source !== "manual" && (
        <p className="mt-2 text-sm text-gray-500">यह बात रिकॉर्डिंग में नहीं मिली।</p>
      )}

      <h3 className="mt-5 text-sm font-semibold text-gray-600">बदलें (manual)</h3>
      {def.type === "boolean" && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className="btn-outline" onClick={() => save(true)}>
            हाँ
          </button>
          <button className="btn-outline" onClick={() => save(false)}>
            नहीं
          </button>
        </div>
      )}
      {def.type === "enum" && (
        <div className="mt-2 grid gap-2">
          {def.enum!.map((e) => (
            <button key={e} className="btn-outline" onClick={() => save(e)}>
              {ENUM_HI[e] ?? e}
            </button>
          ))}
        </div>
      )}
      {(def.type === "number" || def.type === "string") && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            if (def.type === "number") {
              const n = Number(draft.replace(",", "."));
              if (Number.isFinite(n)) save(n);
            } else save(draft.trim());
          }}
        >
          <input
            className="min-h-tap flex-1 rounded-xl border-2 border-gray-200 px-3 text-lg"
            inputMode={def.type === "number" ? "decimal" : "text"}
            placeholder={def.unit ?? ""}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={def.labelEn}
          />
          <button className="btn-primary" type="submit">
            सेव
          </button>
        </form>
      )}
      {field?.suggestion !== undefined && (
        <button className="btn-outline mt-2 w-full" onClick={() => save(field.suggestion!)}>
          {field.suggestion} °C लिखें
        </button>
      )}
    </Sheet>
  );
}
