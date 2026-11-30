"use client";
import { useState } from "react";
import type { RecordFields, VisitType } from "@/lib/core/types";
import { schemaFor } from "@/lib/core/schemas";
import { FieldRow } from "./FieldRow";

export function RecordCard({
  type,
  fields,
  onFieldTap,
}: {
  type: VisitType;
  fields: RecordFields;
  onFieldTap: (id: string) => void;
}) {
  const schema = schemaFor(type);
  const [showDerived, setShowDerived] = useState(false);
  return (
    <section className="card">
      <h2 className="mb-1 text-lg font-bold text-brand">
        {schema.titleHi} <span className="text-sm font-normal text-gray-500">{schema.titleEn}</span>
      </h2>
      <div>
        {schema.fields.map((d) => (
          <FieldRow
            key={d.id}
            label={d.labelHi}
            labelEn={d.labelEn}
            def={d}
            field={fields[d.id]}
            required={d.required}
            onTap={() => onFieldTap(d.id)}
          />
        ))}
      </div>
      <button className="btn mt-2 w-full text-brand" onClick={() => setShowDerived((x) => !x)}>
        ⚙ {showDerived ? "अपने-आप भरे खाने छुपाएँ" : `अपने-आप भरे खाने देखें (${schema.derived.length})`}
      </button>
      {showDerived && (
        <div>
          {schema.derived.map((d) => (
            <FieldRow key={d.id} label={d.labelHi} labelEn={d.labelEn} field={fields[d.id]} />
          ))}
        </div>
      )}
    </section>
  );
}

export function SmallCard({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section className="card">
      <h2 className="mb-1 text-base font-bold text-brand">{title}</h2>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-gray-500">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
