"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { getSetting, setSetting } from "@/lib/client/settings";
import { getHealth, useLiveMode, type Health } from "@/lib/client/api";
import { todayStr } from "@/lib/client/seed";
import { addDays, toUtcMs } from "@/lib/core/dates";
import { ASHA } from "@/lib/core/seedData";
import { SyntheticBanner, Banner } from "@/components/Banner";
import { TopBar } from "@/components/TopBar";
import { MicButton } from "@/components/MicButton";
import { DemoSheet } from "@/components/DemoSheet";
import { Sheet } from "@/components/Sheet";
import { unlockAudio, playPhrase } from "@/lib/audio/play";

function weekStart(today: string): string {
  const dow = new Date(toUtcMs(today)).getUTCDay(); // 0 Sun
  return addDays(today, -((dow + 6) % 7));
}

export default function Home() {
  const router = useRouter();
  const today = todayStr();
  const [health, setHealth] = useState<Health | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [online, setOnline] = useState(true);

  const settings = useLiveQuery(async () => {
    const consent = await getSetting<boolean>("consent", false);
    const dismissed = await getSetting<boolean>("consentBannerDismissed", false);
    return { consent, dismissed };
  }, []);
  const due = useLiveQuery(() => db().dueList.toArray(), [], []);
  const bens = useLiveQuery(() => db().beneficiaries.toArray(), [], []);
  const visits = useLiveQuery(() => db().visits.orderBy("createdAt").reverse().toArray(), [], []);
  const waiting = useLiveQuery(
    async () =>
      (await db().pendingAudio.toArray()).filter((a) => a.context.kind === "visit" && !a.context.visitId)
        .length,
    [],
    0,
  );

  useEffect(() => {
    void getHealth().then(setHealth);
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    if (new URLSearchParams(window.location.search).get("demo")) setDemoOpen(true);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const ws = weekStart(today);
  const we = addDays(ws, 6);
  const weekDue = due.filter((x) => x.date >= ws && x.date <= we);
  // Households whose due visit this week is done (not the number of saved records).
  const weekDone = weekDue.filter((x) => x.done).length;
  const openToday = due.filter((x) => !x.done && x.date <= today);
  // Today's list keeps finished visits (ticked, at the bottom) so the list always matches the counter.
  const doneToday = due.filter((x) => x.done && x.completedDate === today);
  const todayList = [...openToday, ...doneToday];
  const drafts = visits.filter((v) => v.status !== "confirmed");
  const benName = (id: string | null) => bens.find((b) => b.id === id)?.labelHi ?? "परिवार नहीं चुना";

  const live = useLiveMode();

  const startMic = async () => {
    await unlockAudio();
    if (!settings?.consent) return setConsentOpen(true);
    router.push("/listen?live=1");
  };

  return (
    <>
      <SyntheticBanner />
      <TopBar title="Bolti Diary" back={null} />
      <main className="mx-auto grid grid-cols-1 max-w-md gap-4 p-4 pb-16">
        {settings && !settings.dismissed && (
          <Banner tone="info" onClose={() => void setSetting("consentBannerDismissed", true)}>
            माइक और आवाज़-सेवा (Sarvam) इस्तेमाल करने से पहले सहमति चाहिए। आवाज़ सिर्फ़ लिखने के लिए भेजी जाती है और रिकॉर्ड
            सेव होते ही मिटा दी जाती है।{" "}
            {!settings.consent && (
              <button
                className="btn mt-1 min-h-tap bg-brand px-4 text-white"
                onClick={async () => {
                  await setSetting("consent", true);
                  await setSetting("consentBannerDismissed", true);
                }}
              >
                सहमत हूँ
              </button>
            )}
          </Banner>
        )}

        <div>
          <p className="text-gray-600">
            नमस्ते, {ASHA.nameHi} 🙏{" "}
            <button
              className="min-h-tap min-w-tap text-xl"
              aria-label="सुनिए"
              onClick={() => void playPhrase("welcome")}
            >
              🔊
            </button>
          </p>
          <h1 className="text-3xl font-extrabold text-brand">आज का काम</h1>
          <p className="text-sm text-gray-500">
            {ASHA.id} · {ASHA.village} · {today}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="chip bg-brand-light text-brand-dark">
            📒 इस हफ़्ते: {weekDone}/{weekDue.length} visits documented
          </span>
          {!online && <span className="chip bg-gray-200 text-gray-800">📴 ऑफ़लाइन</span>}
          {waiting > 0 && (
            <span className="chip bg-warn-light text-amber-900">⏳ {waiting} visits waiting</span>
          )}
        </div>

        {health && !health.keys.sarvam && (
          <Banner tone="warn">
            <b>Speech key not set – Demo Mode चलाइए</b>
            <br />
            <span className="text-xs">Key not set – Demo Mode chalaiye</span>
            <br />
            <span className="text-xs">
              🎤 माइक फिर भी चलेगा: Chrome की आवाज़-पहचान (Browser STT, demo only)
            </span>
          </Banner>
        )}

        <div className="card flex flex-col items-center gap-4 py-6">
          <MicButton onClick={() => void startMic()} />
          <p className="text-center text-sm text-gray-600">
            विज़िट के बारे में 45 सेकंड तक बोलिए – नाम, वार्ड, वज़न, बुखार, दूध, साँस…
          </p>
          {live === false && (
            <button
              className="btn min-h-[60px] w-full rounded-full border-4 border-warn bg-warn-light text-lg font-extrabold tracking-wide text-amber-900"
              onClick={() => {
                void unlockAudio();
                setDemoOpen(true);
              }}
            >
              ▶ DEMO MODE
            </button>
          )}
        </div>

        {drafts.length > 0 && (
          <section className="card">
            <h2 className="mb-2 font-bold">अधूरे रिकॉर्ड (हाँ बाक़ी)</h2>
            <ul className="grid gap-2">
              {drafts.slice(0, 5).map((v) => (
                <li key={v.id}>
                  <Link href={`/review/${v.id}`} className="btn-outline w-full justify-between">
                    <span>{benName(v.beneficiaryId)}</span>
                    <span className="text-xs">{v.type} · देखें →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="mb-2 font-bold">
            आज की विज़िट ({openToday.length} बाक़ी · {doneToday.length} हो गईं)
          </h2>
          <ul className="grid gap-2">
            {todayList.map((d) => (
              <li key={d.id} className={`card flex items-center gap-3 ${d.done ? "opacity-70" : ""}`}>
                <span className="text-2xl" aria-hidden>
                  {d.type === "HBNC" ? "👶" : "🤰"}
                </span>
                <div className="flex-1">
                  <p className="font-semibold">{d.labelHi}</p>
                  <p className="text-xs text-gray-500">
                    {d.type === "HBNC" ? "HBNC – नवजात विज़िट" : "ANC – गर्भवती विज़िट"}
                  </p>
                </div>
                {d.done ? (
                  d.doneVisitId ? (
                    <Link
                      href={`/review/${d.doneVisitId}`}
                      className="chip min-h-tap bg-brand-light text-brand-dark"
                    >
                      ✓ हो गई
                    </Link>
                  ) : (
                    <span className="chip bg-brand-light text-brand-dark">✓ हो गई</span>
                  )
                ) : (
                  <span className="chip bg-gray-100 text-gray-700">बाक़ी</span>
                )}
              </li>
            ))}
            {!openToday.length && <li className="text-gray-500">आज की सारी विज़िट हो गईं ✓</li>}
          </ul>
        </section>

        <nav className="grid grid-cols-2 gap-2">
          <Link href="/anm" className="btn-outline">
            ANM डैशबोर्ड
          </Link>
          <Link href="/settings" className="btn-outline">
            सेटिंग्स
          </Link>
        </nav>
      </main>

      <DemoSheet open={demoOpen} onClose={() => setDemoOpen(false)} />
      <Sheet open={consentOpen} onClose={() => setConsentOpen(false)} title="सहमति (Consent)">
        <p>
          माइक से आपकी आवाज़ रिकॉर्ड होगी और लिखने के लिए Sarvam (भारत) को भेजी जाएगी। रिकॉर्ड सेव होते ही आवाज़ मिटा दी
          जाएगी। सिर्फ़ नकली डेमो डेटा बोलिए।
        </p>
        <div className="mt-4 grid gap-2">
          <button
            className="btn-primary"
            onClick={async () => {
              await setSetting("consent", true);
              await setSetting("consentBannerDismissed", true);
              setConsentOpen(false);
              router.push("/listen?live=1");
            }}
          >
            सहमत हूँ – शुरू करें
          </button>
          <button
            className="btn-outline"
            onClick={() => {
              setConsentOpen(false);
              if (live === false) setDemoOpen(true);
            }}
          >
            {live === false ? "नहीं – DEMO MODE" : "नहीं"}
          </button>
        </div>
      </Sheet>
    </>
  );
}
