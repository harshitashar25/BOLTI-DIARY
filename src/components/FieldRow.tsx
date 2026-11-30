"use client";
import type { FieldDef, RecordField } from "@/lib/core/types";
import { fmtValue, sourceIcon, statusLabel } from "./format";

export function FieldRow({
  label,
  labelEn,
  def,
  field,
  onTap,
  required,
}: {
  label: string;
  labelEn: string;
  def?: FieldDef;
  field?: RecordField;
  onTap?: () => void;
  required?: boolean;
}) {
  const st = statusLabel(field);
  const src = sourceIcon(field);
  const Tag = onTap ? "button" : "div";
  return (
    <Tag
      onClick={onTap}
      className={`flex min-h-tap w-full items-center gap-3 border-b border-gray-100 py-2 text-left last:border-0 ${
        onTap ? "active:bg-gray-50" : ""
      }`}
    >
      <span className="w-6 text-center text-lg" title={src.label} aria-label={src.label}>
        {src.icon}
      </span>
      <span className="flex-1">
        <span className="block font-semibold leading-tight">
          {label}
          {required && <span className="text-danger"> *</span>}
        </span>
        <span className="block text-xs text-gray-500">{labelEn}</span>
      </span>
      <span className="text-right">
        <span className="block font-bold">{fmtValue(field?.value ?? null, def)}</span>
        {field?.suggestion !== undefined && (
          <span className="block text-xs text-amber-700">सुझाव: {field.suggestion} °C?</span>
        )}
        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${st.cls}`}>
          <span className={`inline-block h-2.5 w-2.5 rounded-full ${st.dot}`} aria-hidden />
          {st.text}
        </span>
      </span>
    </Tag>
  );
}
