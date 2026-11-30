"use client";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { useLiveMode } from "@/lib/client/api";
import { schemaFor } from "@/lib/core/schemas";
import { HBNC_COLUMNS, ANC_COLUMNS } from "@/lib/core/csv";
import { fmtValue } from "@/components/format";
import { ASHA } from "@/lib/core/seedData";
import { DISCLAIMER } from "@/lib/i18n/hi";

export default function PrintPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const visit = useLiveQuery(() => db().visits.get(id), [id]);
  const live = useLiveMode();
  if (!visit) return <p className="p-4">…</p>;
  const schema = schemaFor(visit.type);
  const cols = (visit.type === "HBNC" ? HBNC_COLUMNS : ANC_COLUMNS).filter(
    (c) => !["recordId", "status", "sttProvider"].includes(c),
  );
  const labelOf = (c: string) => {
    const d = schema.fields.find((f) => f.id === c) ?? schema.derived.find((f) => f.id === c);
    return d ? `${d.labelHi} / ${d.labelEn}` : c === "alerts" ? "ख़तरे / Alerts" : c;
  };
  const valueOf = (c: string) => {
    if (c === "alerts") return visit.hits.map((h) => h.ruleId).join(", ") || "—";
    const def = schema.fields.find((f) => f.id === c);
    return fmtValue(visit.fields[c]?.value ?? null, def);
  };
  return (
    <main className="mx-auto max-w-[210mm] bg-white p-6 text-[13px] print:p-0">
      <style>{`@page{size:A4;margin:12mm}`}</style>
      <div className="no-print mb-4 flex gap-2">
        <button className="btn-primary" onClick={() => window.print()}>
          🖨 छापें / Save PDF
        </button>
        <Link href={`/review/${id}`} className="btn-outline">
          ← वापस
        </Link>
      </div>
      <header className="mb-3 border-b-2 border-black pb-2">
        <h1 className="text-xl font-bold">
          {schema.titleHi} रजिस्टर · {schema.titleEn} register
        </h1>
        <p>
          आशा / ASHA: {ASHA.nameHi} ({ASHA.name}, {ASHA.id}) · गाँव: {ASHA.village} · वार्ड:{" "}
          {String(visit.fields.ward?.value ?? "—")} · तारीख़: {String(visit.fields.visitDate?.value ?? "")}
        </p>
        <p className="text-xs">
          {live === false ? "डेमो: सिर्फ़ नकली (synthetic) डेटा · " : ""}Record {visit.id} · {visit.status}
        </p>
      </header>
      <table className="w-full border-collapse">
        <tbody>
          {cols.map((c, i) => (
            <tr key={c} className="border border-black">
              <td className="w-8 border border-black px-1 text-center">{i + 1}</td>
              <td className="w-1/2 border border-black px-2 py-1">{labelOf(c)}</td>
              <td className="border border-black px-2 py-1 font-semibold">{valueOf(c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-10 grid grid-cols-2 gap-8">
        <div className="border-t border-black pt-1">आशा के हस्ताक्षर / ASHA signature</div>
        <div className="border-t border-black pt-1">एएनएम के हस्ताक्षर / ANM signature</div>
      </div>
      <p className="mt-6 text-[10px]">{DISCLAIMER}</p>
    </main>
  );
}
