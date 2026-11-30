"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type VisitRow } from "@/lib/client/db";
import { todayStr } from "@/lib/client/seed";
import { toCsv, HBNC_COLUMNS, ANC_COLUMNS } from "@/lib/core/csv";
import { schemaFor } from "@/lib/core/schemas";
import { ANM } from "@/lib/core/seedData";
import { waAlertLink } from "@/lib/core/share";
import { SyntheticBanner, Banner } from "@/components/Banner";
import { TopBar } from "@/components/TopBar";

type Filter = "all" | "alerts" | "pending" | "confirmed";

function flatRow(v: VisitRow): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const [k, f] of Object.entries(v.fields)) r[k] = f.value;
  r.recordId = v.id;
  r.alerts = v.hits.map((h) => h.ruleId);
  r.status = v.status;
  r.sttProvider = v.demoReplay ? "demo-replay" : v.sttProvider;
  return r;
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AnmPage() {
  const visits = useLiveQuery(() => db().visits.orderBy("createdAt").reverse().toArray(), [], []);
  const alerts = useLiveQuery(() => db().alerts.toArray(), [], []);
  const bens = useLiveQuery(() => db().beneficiaries.toArray(), [], []);
  const referrals = useLiveQuery(() => db().referrals.toArray(), [], []);
  const due = useLiveQuery(() => db().dueList.toArray(), [], []);
  const [filter, setFilter] = useState<Filter>("all");
  const today = todayStr();
  const ben = (id: string | null) => bens.find((b) => b.id === id);

  const kpi = useMemo(() => {
    const todayV = visits.filter((v) => v.state.meta.today === today);
    let req = 0;
    let reqOk = 0;
    for (const v of visits) {
      for (const d of schemaFor(v.type).fields.filter((f) => f.required)) {
        req++;
        if (v.fields[d.id]?.value !== null && v.fields[d.id]?.value !== undefined) reqOk++;
      }
    }
    const n = visits.length || 1;
    return {
      today: todayV.length,
      openAlerts: alerts.filter((a) => a.severity === "red" && !a.acknowledged).length,
      complete: visits.length ? Math.round((reqOk / Math.max(1, req)) * 100) : 0,
      avgFollowups: (visits.reduce((s, v) => s + v.followupCount, 0) / n).toFixed(1),
      reprompts: visits.reduce((s, v) => s + v.repromptCount, 0),
      disagreements: visits.reduce((s, v) => s + v.disagreements.length, 0),
    };
  }, [visits, alerts, today]);

  const shown = visits.filter((v) =>
    filter === "all"
      ? true
      : filter === "alerts"
        ? v.hits.some((h) => h.severity === "red")
        : filter === "pending"
          ? v.status !== "confirmed"
          : v.status === "confirmed",
  );

  const exportCsv = () => {
    const hb = visits.filter((v) => v.type === "HBNC").map(flatRow);
    const an = visits.filter((v) => v.type === "ANC").map(flatRow);
    download(`bolti-diary-hbnc-${today}.csv`, toCsv(hb, HBNC_COLUMNS), "text/csv;charset=utf-8");
    if (an.length)
      setTimeout(
        () => download(`bolti-diary-anc-${today}.csv`, toCsv(an, ANC_COLUMNS), "text/csv;charset=utf-8"),
        300,
      );
  };
  const exportJson = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      note: "Synthetic demo data only",
      visits: visits.map((v) => ({
        ...flatRow(v),
        type: v.type,
        beneficiaryId: v.beneficiaryId,
        transcriptRaw: v.transcriptRaw,
        flags: v.flags,
        editLog: v.editLog,
        demoReplay: v.demoReplay,
      })),
      alerts,
      referrals,
      dueList: due,
    };
    download(`bolti-diary-${today}.json`, JSON.stringify(data, null, 2), "application/json");
  };

  const Kpi = ({ label, value }: { label: string; value: string | number }) => (
    <div className="rounded-xl bg-white p-3 text-center ring-1 ring-black/5">
      <p className="text-2xl font-extrabold text-brand">{value}</p>
      <p className="text-xs text-gray-600">{label}</p>
    </div>
  );

  return (
    <>
      <SyntheticBanner />
      <TopBar title={`ANM डैशबोर्ड · ${ANM.label}`} />
      <main className="mx-auto grid grid-cols-1 max-w-3xl gap-4 p-4 pb-16">
        <Banner tone="info">इसी ब्राउज़र के रिकॉर्ड (demo). Production syncs to a server.</Banner>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Kpi label="आज की विज़िट / visits today" value={kpi.today} />
          <Kpi label="खुले अलर्ट / open alerts" value={kpi.openAlerts} />
          <Kpi label="ज़रूरी खाने भरे / required complete" value={`${kpi.complete}%`} />
          <Kpi label="औसत सवाल / avg follow-ups" value={kpi.avgFollowups} />
          <Kpi label="दोबारा बोलना / re-prompts" value={kpi.reprompts} />
          <Kpi label="क्रॉस-चेक मतभेद / disagreements" value={kpi.disagreements} />
        </div>

        <section className="card">
          <h2 className="mb-2 text-lg font-bold">अलर्ट (Alerts)</h2>
          <ul className="grid gap-2">
            {alerts
              .filter((a) => a.severity === "red")
              .sort((a, b) => b.createdAt - a.createdAt)
              .map((a) => {
                const b = ben(a.beneficiaryId);
                const v = visits.find((x) => x.id === a.visitId);
                const age = v?.fields.age_days?.value;
                return (
                  <li
                    key={a.id}
                    className={`rounded-xl p-3 ring-1 ${a.acknowledged ? "bg-gray-50 ring-gray-200" : "bg-danger-light ring-red-200"}`}
                  >
                    <p className="font-bold">
                      {a.acknowledged ? "✓ " : "⛔ "}
                      {b?.labelHi ?? "?"}
                    </p>
                    <p className="text-sm">
                      {a.messageHi} <span className="text-xs text-gray-500">({a.ruleId})</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {!a.acknowledged && (
                        <button
                          className="btn-outline text-sm"
                          onClick={() =>
                            void db().alerts.update(a.id, { acknowledged: true, acknowledgedAt: Date.now() })
                          }
                        >
                          Mark acknowledged
                        </button>
                      )}
                      <a
                        className="btn bg-[#128C7E] text-sm text-white"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={waAlertLink(ANM.phone, {
                          name: b?.motherNameHi ?? b?.displayNameHi ?? "?",
                          ward: b?.ward ?? null,
                          ageDays: typeof age === "number" ? age : null,
                          reasons: [a.messageHi],
                        })}
                      >
                        WhatsApp
                      </a>
                      <Link className="btn text-sm text-brand" href={`/review/${a.visitId}`}>
                        रिकॉर्ड →
                      </Link>
                    </div>
                  </li>
                );
              })}
            {!alerts.some((a) => a.severity === "red") && <li className="text-gray-500">कोई अलर्ट नहीं</li>}
          </ul>
        </section>

        <section className="card">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h2 className="flex-1 text-lg font-bold">विज़िट (Visits)</h2>
            <button className="btn-outline text-sm" onClick={exportCsv}>
              ⬇ CSV
            </button>
            <button className="btn-outline text-sm" onClick={exportJson}>
              ⬇ JSON
            </button>
          </div>
          <div className="mb-2 flex flex-wrap gap-2" role="tablist">
            {(["all", "alerts", "pending", "confirmed"] as Filter[]).map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                className={`btn text-sm ${filter === f ? "bg-brand text-white" : "bg-gray-100"}`}
                onClick={() => setFilter(f)}
              >
                {{ all: "All", alerts: "Alerts", pending: "Pending", confirmed: "Confirmed" }[f]}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1">लाभार्थी</th>
                  <th>Type</th>
                  <th>Date</th>
                  <th>Alerts</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((v) => (
                  <tr key={v.id} className="border-t">
                    <td className="py-2">
                      <Link
                        className="inline-flex min-h-tap items-center font-semibold text-brand underline"
                        href={`/review/${v.id}`}
                      >
                        {ben(v.beneficiaryId)?.labelHi ?? "—"}
                      </Link>
                      {v.demoReplay && <span className="ml-1 text-xs text-amber-700">demo</span>}
                    </td>
                    <td>{v.type}</td>
                    <td>{v.state.meta.today}</td>
                    <td>
                      {v.hits.filter((h) => h.severity === "red").length
                        ? `⛔ ${v.hits.filter((h) => h.severity === "red").length}`
                        : "—"}
                    </td>
                    <td>{v.status === "confirmed" ? "✓ confirmed" : v.status}</td>
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={5} className="py-3 text-gray-500">
                      कोई रिकॉर्ड नहीं
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}
