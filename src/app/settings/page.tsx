"use client";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getSetting, setSetting } from "@/lib/client/settings";
import { resetDemoData, deleteAllData } from "@/lib/client/seed";
import { getHealth, type Health } from "@/lib/client/api";
import { SyntheticBanner, Banner } from "@/components/Banner";
import { TopBar } from "@/components/TopBar";
import { RULES_VERSION } from "@/lib/core/rules";
import { DISCLAIMER } from "@/lib/i18n/hi";

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-9 w-16 shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-gray-300"}`}
    >
      <span
        className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition ${on ? "left-8" : "left-1"}`}
      />
      <span className="sr-only">{on ? "on" : "off"}</span>
    </button>
  );
}

export default function SettingsPage() {
  const s = useLiveQuery(async () => ({
    consent: await getSetting<boolean>("consent", false),
    overseas: await getSetting<boolean>("overseas", false),
  }));
  const [health, setHealth] = useState<Health | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => void getHealth(true).then(setHealth), []);
  const yesno = (b?: boolean) => (b ? "✓ set" : "✗ not set");

  return (
    <>
      <SyntheticBanner />
      <TopBar title="सेटिंग्स" />
      <main className="mx-auto grid grid-cols-1 max-w-md gap-3 p-4 pb-16">
        {msg && <Banner tone="ok">{msg}</Banner>}
        <section className="card grid gap-3">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="font-bold">सहमति (Consent)</p>
              <p className="text-sm text-gray-500">माइक और आवाज़-सेवा के लिए</p>
            </div>
            <Toggle on={!!s?.consent} onChange={(v) => void setSetting("consent", v)} label="Consent" />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="font-bold">Allow overseas fallback (demo only)</p>
              <p className="text-sm text-gray-500">Sarvam fail हो तो Whisper (Groq/OpenAI)</p>
            </div>
            <Toggle
              on={!!s?.overseas}
              onChange={(v) => void setSetting("overseas", v)}
              label="Overseas fallback"
            />
          </div>
          {s?.overseas && <Banner tone="danger">audio leaves India – आवाज़ भारत से बाहर जा सकती है</Banner>}
        </section>

        <section className="card">
          <p className="mb-2 font-bold">Key status</p>
          <ul className="text-sm">
            <li>Sarvam (STT / TTS / LLM): {yesno(health?.keys.sarvam)}</li>
            <li>LLM: {yesno(health?.keys.llm)}</li>
            <li>Whisper fallback: {yesno(health?.keys.whisper)}</li>
          </ul>
          <p className="mt-2 text-xs text-gray-500">
            Version {health?.version ?? "?"} · rules {RULES_VERSION}
          </p>
        </section>

        <section className="card grid gap-2">
          <button
            className="btn-outline"
            onClick={async () => {
              await resetDemoData();
              setMsg("डेमो डेटा आज की तारीख़ से फिर से बना दिया (सहमति बनी रही)।");
            }}
          >
            ↺ Reset demo data
          </button>
          <button
            className="btn border-2 border-danger text-danger"
            onClick={() => {
              if (confirm("सारा डेटा (सहमति समेत) इस ब्राउज़र से मिटा दें?")) void deleteAllData();
            }}
          >
            🗑 Delete all data
          </button>
        </section>
        <p className="text-xs text-gray-500">{DISCLAIMER}</p>
      </main>
    </>
  );
}
