"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { SyntheticBanner, Banner } from "@/components/Banner";
import { TopBar } from "@/components/TopBar";
import { Waveform } from "@/components/Waveform";
import { HouseholdPicker } from "@/components/HouseholdPicker";
import { Sheet } from "@/components/Sheet";
import { getClip } from "@/lib/client/demo";
import { db, type VisitRow } from "@/lib/client/db";
import { createVisit, rerunVisit, unseenRed, extractOrHeuristic } from "@/lib/client/runVisit";
import { enqueueAudio } from "@/lib/client/queue";
import { transcribeWav, ApiError, getHealth } from "@/lib/client/api";
import { browserSttAvailable, listenOnce, type ListenHandle } from "@/lib/audio/browserStt";
import { getSetting } from "@/lib/client/settings";
import { qualityGate, MAX_REPROMPTS, type AudioMetrics } from "@/lib/audio/quality";
import { playPhrase, unlockAudio } from "@/lib/audio/play";
import { startCapture, type CaptureHandle, TARGET_SR } from "@/lib/audio/capture";
import { splitPcm } from "@/lib/audio/chunk";
import { encodeWav } from "@/lib/audio/wav";
import { PHRASES, KEY_NOT_SET } from "@/lib/i18n/hi";
import type { Beneficiary } from "@/lib/core/types";
import { uid } from "@/lib/core/uid";

type Phase = "idle" | "cue" | "recording" | "processing" | "noise" | "disambig" | "pick" | "error" | "queued";

function ListenInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const demoId = sp.get("demo");
  const clip = getClip(demoId);
  const reprompts = Number(sp.get("r") ?? "0");

  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [typed, setTyped] = useState("");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [visit, setVisit] = useState<VisitRow | null>(null);
  const [errorCode, setErrorCode] = useState<string>("");
  const [bens, setBens] = useState<Beneficiary[]>([]);
  const [status, setStatus] = useState("");
  const cap = useRef<CaptureHandle | null>(null);
  const stt = useRef<ListenHandle | null>(null);
  const [mode, setMode] = useState<"server" | "browser">("server");
  const started = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    void db().beneficiaries.toArray().then(setBens);
  }, []);

  const go = useCallback(
    (v: VisitRow) => {
      const red = unseenRed(v);
      router.replace(red.length ? `/alert/${v.id}` : `/review/${v.id}`);
    },
    [router],
  );

  const afterVisit = useCallback(
    async (v: VisitRow) => {
      setVisit(v);
      if (v.beneficiaryId) return go(v);
      const amb = v.state.resolve.ambiguity;
      if (amb.length >= 2) {
        setPhase("disambig");
        const p = playPhrase("d_sunita", PHRASES.d_sunita);
        if (clip?.disambiguation) {
          await Promise.race([p, new Promise((r) => setTimeout(r, 4000))]);
          await new Promise((r) => setTimeout(r, clip.disambiguation!.afterMs));
          const cur = await db().visits.get(v.id);
          if (cur && !cur.beneficiaryId) {
            const nv = await rerunVisit(v.id, { beneficiaryId: clip.disambiguation.autoPickBeneficiaryId });
            if (nv) go(nv);
          }
        }
        return;
      }
      setPhase("pick");
    },
    [clip, go],
  );

  const pickBeneficiary = async (id: string) => {
    if (!visit) return;
    const nv = await rerunVisit(visit.id, { beneficiaryId: id });
    if (nv) go(nv);
  };

  // Spoken "बोलिए, मैं सुन रही हूँ" — finishes before the mic opens so it is not recorded.
  const cue = useCallback(async () => {
    setPhase("cue");
    await Promise.race([playPhrase("listen_cue", PHRASES.listen_cue), new Promise((r) => setTimeout(r, 4000))]);
  }, []);

  const noise = async () => {
    setPhase("noise");
    await playPhrase("noise");
  };

  // ---------- DEMO ----------
  const runDemo = useCallback(async () => {
    if (!clip) return;
    setPhase("recording");
    const t0 = Date.now();
    timer.current = setInterval(() => setSeconds(Math.floor((Date.now() - t0) / 1000)), 250);
    const total = 6000;
    const text = clip.transcriptRaw;
    // Time-based, so throttled timers (background tabs, low-end phones) can't stretch the demo.
    for (;;) {
      const f = Math.min(1, (Date.now() - t0) / total);
      setTyped(text.slice(0, Math.ceil(text.length * f)));
      if (f >= 1) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    if (timer.current) clearInterval(timer.current);
    setPhase("processing");
    const gate = qualityGate(clip.audioMetrics, clip.transcriptRaw);
    if (!gate.ok) return noise();
    const v = await createVisit({
      transcript: clip.transcriptRaw,
      extraction: clip.extraction.fields,
      extractor: "llm-result",
      sttProvider: "demo-replay",
      durationSec: clip.audioMetrics.durationSec,
      repromptCount: reprompts,
      demoClipId: clip.id,
    });
    await afterVisit(v);
  }, [clip, reprompts, afterVisit]);

  // ---------- LIVE ----------
  const processLive = useCallback(
    async (pcm: Float32Array, wav: Blob, metrics: AudioMetrics) => {
      setPhase("processing");
      const gate = qualityGate(metrics);
      if (!gate.ok) return noise();
      const pending = await enqueueAudio(wav, {
        kind: "visit",
        durationSec: metrics.durationSec,
        repromptCount: reprompts,
      });
      if (!navigator.onLine) return setPhase("queued");
      const overseas = await getSetting<boolean>("overseas", false);
      let transcript = "";
      let provider = "sarvam";
      try {
        setStatus("आवाज़ से लिख रहे हैं…");
        const parts = splitPcm(pcm, TARGET_SR, 28);
        const texts: string[] = [];
        for (const p of parts) {
          const blob = parts.length === 1 ? wav : new Blob([encodeWav(p, TARGET_SR)], { type: "audio/wav" });
          const t = await transcribeWav(blob, overseas);
          texts.push(t.transcript);
          provider = t.provider;
        }
        transcript = texts.join(" ").trim();
      } catch (e) {
        const code = e instanceof ApiError ? e.code : "error";
        if (code === "key_not_set" || code === "bad_audio") await db().pendingAudio.delete(pending.id);
        if (code === "offline") return setPhase("queued");
        setErrorCode(code);
        return setPhase("error");
      }
      if (qualityGate(metrics, transcript).reasons.includes("few_words")) {
        await db().pendingAudio.delete(pending.id);
        return noise();
      }
      setStatus("रिकॉर्ड भर रहे हैं…");
      const ex = await extractOrHeuristic(transcript, null);
      const v = await createVisit({
        transcript,
        extraction: ex.extraction,
        extractor: ex.extractor,
        sttProvider: provider,
        durationSec: metrics.durationSec,
        repromptCount: reprompts,
      });
      await db().pendingAudio.update(pending.id, { context: { ...pending.context, visitId: v.id } });
      await afterVisit(v);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reprompts, afterVisit],
  );

  const stopLive = useCallback(async () => {
    const h = cap.current;
    if (!h) return;
    cap.current = null;
    if (timer.current) clearInterval(timer.current);
    setAnalyser(null);
    setPhase("processing");
    try {
      const rec = await h.stop();
      await processLive(rec.pcm, rec.wav, rec.metrics);
    } catch {
      setErrorCode("bad_audio");
      setPhase("error");
    }
  }, [processLive]);

  // ---------- LIVE, keyless: browser speech recognition ----------
  const processText = useCallback(
    async (transcript: string, durationSec: number) => {
      setPhase("processing");
      if (qualityGate({ speechSec: 3, meanRms: 1, clipRatio: 0 }, transcript).reasons.includes("few_words"))
        return noise();
      setStatus("रिकॉर्ड भर रहे हैं…");
      const ex = await extractOrHeuristic(transcript, null);
      const v = await createVisit({
        transcript,
        extraction: ex.extraction,
        extractor: ex.extractor,
        sttProvider: "browser",
        durationSec,
        repromptCount: reprompts,
      });
      await afterVisit(v);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reprompts, afterVisit],
  );

  const startBrowser = useCallback(async () => {
    setMode("browser");
    setTyped("");
    await cue();
    setPhase("recording");
    const t0 = Date.now();
    timer.current = setInterval(() => setSeconds(Math.floor((Date.now() - t0) / 1000)), 250);
    const h = listenOnce({
      lang: "hi-IN",
      silenceMs: 2500,
      noSpeechMs: 10000,
      maxMs: 60000,
      onInterim: setTyped,
    });
    stt.current = h;
    try {
      const text = await h.result;
      if (timer.current) clearInterval(timer.current);
      stt.current = null;
      await processText(text, (Date.now() - t0) / 1000);
    } catch (e) {
      if (timer.current) clearInterval(timer.current);
      setErrorCode((e as Error).message === "mic_unavailable" ? "mic_unavailable" : "stt_failed");
      setPhase("error");
    }
  }, [processText, cue]);

  const stopAny = useCallback(() => {
    if (stt.current) {
      setPhase("processing");
      stt.current.stop();
    } else void stopLive();
  }, [stopLive]);

  const startLive = useCallback(async () => {
    await unlockAudio();
    const health = await getHealth();
    if (!health?.keys.sarvam) {
      if (browserSttAvailable()) return startBrowser();
      setErrorCode("key_not_set");
      return setPhase("error");
    }
    try {
      await cue();
      const h = await startCapture({ onAutoStop: () => void stopLive(), maxSec: 90 });
      cap.current = h;
      setAnalyser(h.analyser);
      setPhase("recording");
      const t0 = Date.now();
      timer.current = setInterval(() => setSeconds(Math.floor((Date.now() - t0) / 1000)), 250);
    } catch {
      setErrorCode("mic_unavailable");
      setPhase("error");
    }
  }, [stopLive, startBrowser, cue]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (clip) void runDemo();
    else void startLive();
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [clip, runDemo, startLive]);

  useEffect(
    () => () => {
      cap.current?.cancel();
      stt.current?.abort();
    },
    [],
  );

  const manualForm = async () => {
    const v = await createVisit({
      transcript: "",
      extraction: null,
      extractor: "heuristic",
      sttProvider: "manual",
      durationSec: 0,
      repromptCount: reprompts,
      visitId: uid("v"),
    });
    setVisit(v);
    setPhase("pick");
  };

  const retryHref = clip ? `/listen?demo=clipA&r=${reprompts + 1}` : `/listen?live=1&r=${reprompts + 1}`;
  const amb = visit?.state.resolve.ambiguity ?? [];

  return (
    <>
      <SyntheticBanner />
      <TopBar title={clip ? `Demo replay · ${clip.id}` : "सुन रही हूँ"} />
      <main className="mx-auto grid grid-cols-1 max-w-md gap-4 p-4">
        {phase === "cue" && (
          <section className="card grid gap-3 text-center">
            <p className="text-2xl font-bold text-brand">बोलिए, मैं सुन रही हूँ 🎤</p>
            <p className="text-sm text-gray-500">माइक खुल रहा है…</p>
          </section>
        )}
        {phase === "recording" && (
          <section className="card grid gap-3">
            <p className="text-center text-xl font-bold text-brand">{clip ? "बोल रही हूँ… 🎤" : "बोलिए… सुन रही हूँ 🎤"}</p>
            <Waveform analyser={analyser} active />
            <p className="text-center font-mono text-2xl">
              {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
            </p>
            {(clip || mode === "browser") && (
              <p className="min-h-[5rem] rounded-xl bg-gray-50 p-3 text-base leading-relaxed">
                {typed || (clip ? "" : "बोलिए… नाम, वार्ड, उम्र, वज़न, दूध, साँस, बुखार")}
                <span className="animate-pulse">▍</span>
              </p>
            )}
            {!clip && (
              <button className="btn-danger min-h-[64px] text-lg" onClick={stopAny}>
                ■ बोल दिया (Stop)
              </button>
            )}
            {mode === "browser" && (
              <p className="text-center text-xs text-gray-500">
                Browser STT (Chrome, demo only) · Sarvam key not set
              </p>
            )}
            {clip && <p className="text-center text-xs text-gray-500">Demo replay · {clip.source}</p>}
          </section>
        )}
        {phase === "processing" && (
          <section className="card text-center">
            <p className="animate-pulse text-lg font-semibold">⏳ {status || "समझ रही हूँ…"}</p>
          </section>
        )}
        {phase === "noise" && (
          <section className="card grid gap-3 text-center">
            <p className="text-lg font-bold text-amber-800">🔇 {PHRASES.noise}</p>
            <p className="text-sm text-gray-600">दोबारा कोशिश: {reprompts + 1}</p>
            {reprompts + 1 > MAX_REPROMPTS && !clip ? (
              <button className="btn-primary" onClick={() => void manualForm()}>
                ✍ हाथ से भरें (manual form)
              </button>
            ) : (
              <a href={retryHref} className="btn-primary">
                {clip ? "Clip A से दोबारा" : "🎤 दोबारा बोलिए"}
              </a>
            )}
            <Link href="/" className="btn-outline">
              होम
            </Link>
          </section>
        )}
        {phase === "queued" && (
          <section className="card grid gap-3 text-center">
            <p className="text-lg font-bold">📴 इंटरनेट नहीं है</p>
            <p>आवाज़ सेव हो गई – 1 visit waiting. इंटरनेट आते ही अपने-आप रिकॉर्ड बनेगा।</p>
            <Link href="/" className="btn-primary">
              होम
            </Link>
          </section>
        )}
        {phase === "error" && (
          <section className="card grid gap-3 text-center">
            {errorCode === "key_not_set" ? (
              <Banner tone="warn">
                <b>{KEY_NOT_SET}</b>
              </Banner>
            ) : errorCode === "mic_unavailable" ? (
              <Banner tone="warn">माइक नहीं मिला। माइक की अनुमति दीजिए (HTTPS या localhost ज़रूरी)।</Banner>
            ) : (
              <Banner tone="danger">आवाज़-सेवा अभी नहीं चल रही ({errorCode}). आवाज़ कतार में सेव है।</Banner>
            )}
            <Link href="/listen?demo=clipA" className="btn-primary">
              डेमो रीप्ले से देखें
            </Link>
            {errorCode === "mic_unavailable" && (
              <button className="btn-outline" onClick={() => void startLive()}>
                🎤 फिर कोशिश
              </button>
            )}
            <Link href="/" className="btn-outline">
              होम
            </Link>
          </section>
        )}
      </main>

      <Sheet open={phase === "disambig"} onClose={() => setPhase("pick")} title="कौन सी सुनीता?">
        <p className="mb-3">🔊 {PHRASES.d_sunita}</p>
        <div className="grid gap-2">
          {amb.map((a) => (
            <button
              key={a.beneficiaryId}
              className="btn-outline text-lg"
              onClick={() => void pickBeneficiary(a.beneficiaryId)}
            >
              {a.labelHi}
            </button>
          ))}
        </div>
        {clip?.disambiguation && (
          <p className="mt-3 text-xs text-gray-500">Demo: 1.5 s में अपने-आप वार्ड 3 चुनेगा</p>
        )}
      </Sheet>
      <HouseholdPicker
        open={phase === "pick"}
        onClose={() => visit && router.replace(`/review/${visit.id}`)}
        beneficiaries={bens}
        onPick={(b) => void pickBeneficiary(b.id)}
        title="किसकी विज़िट थी? परिवार चुनिए"
      />
    </>
  );
}

export default function ListenPage() {
  return (
    <Suspense fallback={<p className="p-4">…</p>}>
      <ListenInner />
    </Suspense>
  );
}
