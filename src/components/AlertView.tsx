"use client";
import type { RuleHit } from "@/lib/core/types";
import { ALERT_ACTION, DISCLAIMER } from "@/lib/i18n/hi";

export function AlertView({
  hits,
  name,
  ward,
  stampAt,
  telHref,
  waHref,
  onReplay,
  onContinue,
}: {
  hits: RuleHit[];
  name: string;
  ward: string;
  stampAt: string | null;
  telHref: string;
  waHref: string;
  onReplay: () => void;
  onContinue: () => void;
}) {
  return (
    <main className="min-h-screen bg-danger px-4 pb-10 pt-6 text-white" role="alert">
      <div className="mx-auto max-w-md">
        <p className="text-5xl" aria-hidden>
          ⛔
        </p>
        <h1 className="mt-2 text-3xl font-extrabold">ख़तरा! (Danger sign)</h1>
        <p className="mt-1 text-lg font-semibold">
          {name} · वार्ड {ward}
        </p>
        <ol className="mt-4 grid gap-2">
          {hits.map((h, i) => (
            <li key={h.ruleId} className="rounded-2xl bg-white/15 p-3">
              <p className="text-lg font-bold">
                {i + 1}. {h.messageHi}
              </p>
              <p className="text-xs opacity-80">
                {h.messageEn} · {h.ruleId}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-2xl bg-white p-3 text-center text-xl font-extrabold text-danger">
          {ALERT_ACTION}
        </p>
        <div className="mt-4 grid gap-3">
          <a href={telHref} className="btn min-h-[64px] bg-white text-lg text-danger">
            📞 एएनएम को कॉल करें
          </a>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn min-h-[64px] bg-[#128C7E] text-lg text-white"
          >
            💬 WhatsApp से भेजें
          </a>
          <button className="btn border-2 border-white text-white" onClick={onReplay}>
            🔊 फिर सुनिए
          </button>
        </div>
        {stampAt && (
          <p className="mt-4 inline-block -rotate-2 rounded-lg border-4 border-white px-3 py-1 text-lg font-extrabold">
            ✓ रेफ़रल दर्ज · {stampAt}
          </p>
        )}
        <button className="btn mt-6 w-full bg-white/90 text-lg text-gray-900" onClick={onContinue}>
          आगे बढ़ें →
        </button>
        <p className="mt-6 text-xs opacity-90">{DISCLAIMER}</p>
      </div>
    </main>
  );
}
