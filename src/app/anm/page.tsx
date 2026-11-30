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
import { useLiveMode } from "@/lib/client/api";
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
  const live = useLiveMode();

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
      // visits with at least one unacknowledged red alert (matches the alert list)
      openAlerts: new Set(alerts.filter((a) => a.severity === "red" && !a.acknowledged).map((a) => a.visitId))
        .size,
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

  // One alert card per visit (a visit can trip several rules, e.g. N08 + N01).
  const alertGroups = useMemo(() => {
    const byVisit = new Map<string, typeof alerts>();
    for (const a of alerts.filter((x) => x.severity === "red")) {
      byVisit.set(a.visitId, [...(byVisit.get(a.visitId) ?? []), a]);
    }
    return [...byVisit.entries()]
      .map(([visitId, list]) => ({
        visitId,
        list,
        open: list.some((a) => !a.acknowledged),
        at: Math.max(...list.map((a) => a.createdAt)),
      }))
      .sort((x, y) => Number(y.open) - Number(x.open) || y.at - x.at);
  }, [alerts]);

  const time = (ms: number) =>
    new Date(ms).toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit" });
  const redCount = (v: VisitRow) => v.hits.filter((h) => h.severity === "red").length;
  const StatusChip = ({ v }: { v: VisitRow }) =>
    v.status === "confirmed" ? (
      <span className="chip bg-brand-light text-brand-dark">✓ confirmed</span>
    ) : (
      <span className="chip bg-warn-light text-amber-900">
        ⏳ {v.status === "pending" ? "pending" : "draft"}
      </span>
    );
  const AlertChip = ({ v }: { v: VisitRow }) =>
    redCount(v) ? (
      <span className="chip bg-danger-light text-red-800">⛔ {redCount(v)}</span>
    ) : (
      <span className="text-gray-400">—</span>
    );

  const kpis: [string, string, string | number, string?][] = [
    ["आज की विज़िट", "visits today", kpi.today],
    ["खुले अलर्ट", "open alerts", kpi.openAlerts, kpi.openAlerts ? "text-danger" : undefined],
    ["ज़रूरी खाने भरे", "required complete", `${kpi.complete}%`],
    ["औसत सवाल", "avg follow-ups", kpi.avgFollowups],
    ["दोबारा बोलना", "re-prompts", kpi.reprompts],
    ["क्रॉस-चेक मतभेद", "disagreements", kpi.disagreements],
  ];

  return (
    <>
      <SyntheticBanner />
      <TopBar title={`ANM डैशबोर्ड · ${ANM.nameHi}`} />
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-4 p-4 pb-16">
        <Banner tone="info">
          {live === false
            ? "इसी ब्राउज़र के रिकॉर्ड (demo). Production syncs to a server."
            : "इसी ब्राउज़र के रिकॉर्ड · Production syncs to a server."}
        </Banner>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {kpis.map(([hi, en, value, cls]) => (
            <div
              key={en}
              className="flex min-h-[96px] flex-col justify-between rounded-2xl bg-white p-3 ring-1 ring-black/5"
            >
              <p className={`text-3xl font-extrabold leading-none ${cls ?? "text-brand"}`}>{value}</p>
              <p className="text-sm font-semibold leading-tight text-gray-800">
                {hi}
                <span className="block text-xs font-normal text-gray-500">{en}</span>
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <section className="card lg:col-span-5">
            <h2 className="mb-3 text-lg font-bold">
              अलर्ट (Alerts){" "}
              <span className="text-sm font-normal text-gray-500">
                {alertGroups.filter((g) => g.open).length} खुले · {alertGroups.length} कुल
              </span>
            </h2>
            <ul className="grid gap-3">
              {alertGroups.map((g) => {
                const v = visits.find((x) => x.id === g.visitId);
                const b = ben(v?.beneficiaryId ?? g.list[0].beneficiaryId);
                const age = v?.fields.age_days?.value;
                return (
                  <li
                    key={g.visitId}
                    className={`rounded-2xl p-3 ring-1 ${g.open ? "bg-danger-light ring-red-200" : "bg-gray-50 ring-gray-200"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold leading-snug">
                        {g.open ? "⛔ " : "✓ "}
                        {b?.labelHi ?? "?"}
                      </p>
                      <span className="shrink-0 text-xs text-gray-500">{time(g.at)}</span>
                    </div>
                    <ul className="mt-1 list-disc pl-5 text-sm leading-snug">
                      {g.list.map((a) => (
                        <li key={a.id}>
                          {a.messageHi} <span className="text-xs text-gray-500">{a.ruleId}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {g.open ? (
                        <button
                          className="btn-outline px-2 text-sm"
                          onClick={() =>
                            void Promise.all(
                              g.list.map((a) =>
                                db().alerts.update(a.id, { acknowledged: true, acknowledgedAt: Date.now() }),
                              ),
                            )
                          }
                        >
                          ✓ Acknowledge
                        </button>
                      ) : (
                        <span className="flex items-center justify-center text-sm font-semibold text-brand">
                          ✓ देख लिया
                        </span>
                      )}
                      <a
                        className="btn bg-[#128C7E] px-2 text-sm text-white"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={waAlertLink(ANM.phone, {
                          name: b?.motherNameHi ?? b?.displayNameHi ?? "?",
                          ward: b?.ward ?? null,
                          ageDays: typeof age === "number" ? age : null,
                          reasons: g.list.map((a) => a.messageHi),
                        })}
                      >
                        WhatsApp
                      </a>
                      <Link className="btn-outline px-2 text-sm" href={`/review/${g.visitId}`}>
                        रिकॉर्ड →
                      </Link>
                    </div>
                  </li>
                );
              })}
              {!alertGroups.length && <li className="text-gray-500">कोई अलर्ट नहीं</li>}
            </ul>
          </section>

          <section className="card lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="flex-1 text-lg font-bold">विज़िट (Visits)</h2>
              <button className="btn-outline text-sm" onClick={exportCsv}>
                ⬇ CSV
              </button>
              <button className="btn-outline text-sm" onClick={exportJson}>
                ⬇ JSON
              </button>
            </div>
            <div className="mb-3 grid grid-cols-4 gap-2" role="tablist">
              {(["all", "alerts", "pending", "confirmed"] as Filter[]).map((f) => (
                <button
                  key={f}
                  role="tab"
                  aria-selected={filter === f}
                  className={`btn px-1 text-sm ${filter === f ? "bg-brand text-white" : "bg-gray-100"}`}
                  onClick={() => setFilter(f)}
                >
                  {{ all: "All", alerts: "Alerts", pending: "Pending", confirmed: "Confirmed" }[f]}
                </button>
              ))}
            </div>

            {/* Phones: stacked rows */}
            <ul className="grid gap-2 sm:hidden">
              {shown.map((v) => (
                <li key={v.id}>
                  <Link
                    href={`/review/${v.id}`}
                    className="flex min-h-tap items-center gap-3 rounded-xl p-2 ring-1 ring-gray-200"
                  >
                    <span className="flex-1">
                      <span className="block font-semibold text-brand">
                        {ben(v.beneficiaryId)?.labelHi ?? "—"}
                      </span>
                      <span className="text-xs text-gray-500">
                        {v.type} · {v.state.meta.today} {time(v.createdAt)}
                        {v.demoReplay ? " · demo" : ""}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <AlertChip v={v} />
                      <StatusChip v={v} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Tablet / desktop: aligned table */}
            <table className="hidden w-full table-fixed text-sm sm:table">
              <colgroup>
                <col />
                <col className="w-20" />
                <col className="w-36" />
                <col className="w-20" />
                <col className="w-32" />
              </colgroup>
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="py-2 pr-2 font-semibold">लाभार्थी</th>
                  <th className="px-2 font-semibold">Type</th>
                  <th className="px-2 font-semibold">Date</th>
                  <th className="px-2 text-center font-semibold">Alerts</th>
                  <th className="pl-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((v) => (
                  <tr key={v.id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="py-2 pr-2 align-middle">
                      <Link
                        className="block min-h-tap content-center truncate font-semibold text-brand underline"
                        href={`/review/${v.id}`}
                      >
                        {ben(v.beneficiaryId)?.labelHi ?? "—"}
                      </Link>
                      {v.demoReplay && <span className="text-xs text-amber-700">demo replay</span>}
                    </td>
                    <td className="px-2 align-middle">
                      <span className="chip bg-gray-100 text-gray-700">{v.type}</span>
                    </td>
                    <td className="px-2 align-middle tabular-nums text-gray-700">
                      {v.state.meta.today}
                      <span className="block text-xs text-gray-500">{time(v.createdAt)}</span>
                    </td>
                    <td className="px-2 text-center align-middle">
                      <AlertChip v={v} />
                    </td>
                    <td className="pl-2 align-middle">
                      <StatusChip v={v} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p className="py-3 text-gray-500">कोई रिकॉर्ड नहीं</p>}
          </section>
        </div>
      </main>
    </>
  );
}
