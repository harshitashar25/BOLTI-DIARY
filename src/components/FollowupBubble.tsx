"use client";
import { useEffect, useRef, useState } from "react";
import type { VisitRow } from "@/lib/client/db";
import { PHRASES, SWEEP_CHIPS } from "@/lib/i18n/hi";
import { playPhrase } from "@/lib/audio/play";
import { startCapture, type CaptureHandle } from "@/lib/audio/capture";
import { transcribeWav } from "@/lib/client/api";
import { listenOnce, type ListenHandle } from "@/lib/audio/browserStt";
import { Waveform } from "./Waveform";

type Phase = "asking" | "listening" | "thinking" | "typing" | "idle";

export function FollowupBubble({
  visit,
  demoAnswers,
  liveMic,
  paused = false,
  browserStt = false,
  allowOverseas,
  onAnswer,
  onChip,
  onChipsDone,
}: {
  visit: VisitRow;
  demoAnswers: { fieldId: string; answerTranscript: string }[] | null;
  liveMic: boolean;
  /** a red alert is about to be shown: don't ask or listen yet */
  paused?: boolean;
  /** no Sarvam key: listen with the browser's speech recognition */
  browserStt?: boolean;
  allowOverseas: boolean;
  onAnswer: (questionId: string, answer: string) => Promise<void>;
  onChip: (fieldId: string) => Promise<void>;
  onChipsDone: () => Promise<void>;
}) {
  const q = visit.state.followupQueue[0];
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [heard, setHeard] = useState("");
  const [num, setNum] = useState("");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [voiceMode, setVoiceMode] = useState<string>("");
  const runKey = useRef<string>("");
  const cap = useRef<CaptureHandle | null>(null);
  const stt = useRef<ListenHandle | null>(null);
  const busy = useRef(false);

  const submit = async (answer: string) => {
    if (!q || busy.current) return;
    busy.current = true;
    cap.current?.cancel();
    cap.current = null;
    stt.current?.abort();
    stt.current = null;
    setAnalyser(null);
    setHeard(answer);
    setPhase("thinking");
    try {
      await onAnswer(q.questionId, answer);
    } finally {
      busy.current = false;
      setNum("");
      setTyped("");
    }
  };

  useEffect(() => {
    if (!q || paused) return;
    const key = `${visit.id}:${visit.followupCount}:${q.questionId}`;
    if (runKey.current === key) return;
    runKey.current = key;
    let cancelled = false;
    (async () => {
      setHeard("");
      setPhase("asking");
      const mode = await playPhrase(q.questionId);
      setVoiceMode(mode);
      if (cancelled) return;
      if (demoAnswers) {
        const a = demoAnswers[visit.followupCount]?.answerTranscript;
        if (!a) return setPhase("idle");
        setPhase("typing");
        const t0 = Date.now();
        const total = Math.min(1500, a.length * 45);
        for (;;) {
          if (cancelled) return;
          const f = Math.min(1, (Date.now() - t0) / total);
          setTyped(a.slice(0, Math.ceil(a.length * f)));
          if (f >= 1) break;
          await new Promise((r) => setTimeout(r, 60));
        }
        await new Promise((r) => setTimeout(r, 500));
        if (!cancelled) await submit(a);
        return;
      }
      if (!liveMic) return setPhase("idle");
      await listen();
    })();
    return () => {
      cancelled = true;
      stt.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.questionId, visit.followupCount, visit.id, paused]);

  const listen = async () => {
    setTyped("");
    setPhase("listening");
    if (browserStt) {
      const h = listenOnce({
        lang: "hi-IN",
        silenceMs: 1500,
        noSpeechMs: 8000,
        maxMs: 15000,
        onInterim: setTyped,
      });
      stt.current = h;
      try {
        const text = await h.result;
        if (stt.current !== h) return; // answered by tap meanwhile
        stt.current = null;
        if (text.trim()) await submit(text);
        else setPhase("idle");
      } catch {
        stt.current = null;
        setPhase("idle");
      }
      return;
    }
    try {
      const h = await startCapture({ maxSec: 15, onAutoStop: () => void stopAndSend() });
      cap.current = h;
      setAnalyser(h.analyser);
    } catch {
      setPhase("idle");
    }
  };

  const stopAndSend = async () => {
    if (stt.current) {
      stt.current.stop();
      return;
    }
    const h = cap.current;
    if (!h) return;
    cap.current = null;
    setAnalyser(null);
    setPhase("thinking");
    try {
      const rec = await h.stop();
      const t = await transcribeWav(rec.wav, allowOverseas);
      await submit(t.transcript);
    } catch {
      setPhase("idle");
    }
  };

  if (!q && visit.state.chipsNeeded) {
    return (
      <section className="card ring-2 ring-warn" aria-live="polite">
        <p className="font-bold">कौन सा लक्षण? (tap करें)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {SWEEP_CHIPS.map((c) => (
            <button
              key={c.fieldId}
              className={`btn ${visit.fields[c.fieldId]?.value === true ? "bg-danger text-white" : "border-2 border-danger text-danger"}`}
              onClick={() => void onChip(c.fieldId)}
            >
              {c.labelHi}
            </button>
          ))}
        </div>
        <button className="btn-outline mt-3 w-full" onClick={() => void onChipsDone()}>
          हो गया
        </button>
      </section>
    );
  }
  if (!q || paused) return null;

  const text = PHRASES[q.questionId] ?? q.questionId;
  return (
    <section className="card ring-2 ring-brand" aria-live="polite">
      <div className="flex items-start gap-2">
        <span className="text-2xl" aria-hidden>
          🗣
        </span>
        <div className="flex-1">
          <p className="text-xs font-semibold text-gray-500">
            सवाल {visit.followupCount + 1} / 3{q.reason === "disagreement" ? " · दोबारा तसदीक़" : ""}
            {voiceMode === "voice-fallback" ? " · voice fallback" : ""}
          </p>
          <p className="text-lg font-bold leading-snug">{text}</p>
        </div>
        <button
          className="btn min-w-tap text-xl"
          aria-label="फिर सुनिए"
          onClick={() => void playPhrase(q.questionId)}
        >
          🔊
        </button>
      </div>

      {phase === "listening" && (
        <div className="mt-3">
          <p className="mb-2 text-center font-bold text-brand">🎤 बोलिए… सुन रही हूँ</p>
          <Waveform analyser={analyser} active />
          {browserStt && typed && (
            <p className="mt-2 rounded-xl bg-brand-light p-2 font-semibold">🎤 {typed}</p>
          )}
          <button className="btn-danger mt-2 w-full" onClick={() => void stopAndSend()}>
            ■ बोल दिया
          </button>
        </div>
      )}
      {phase === "typing" && (
        <p className="mt-3 rounded-xl bg-brand-light p-3 font-semibold">
          🎤 {typed}
          <span className="animate-pulse">▍</span>
        </p>
      )}
      {phase === "thinking" && <p className="mt-3 text-gray-600">🎤 “{heard}” … समझ रही हूँ</p>}
      {phase === "asking" && <p className="mt-3 text-gray-600">🔊 सवाल सुनिए…</p>}
      {phase === "idle" && liveMic && !demoAnswers && (
        <button className="btn-primary mt-3 w-full" onClick={() => void listen()}>
          🎤 जवाब बोलिए
        </button>
      )}

      {!demoAnswers && phase !== "thinking" && (
        <div className="mt-3">
          <p className="mb-1 text-xs text-gray-500">या tap करके जवाब दें:</p>
          {(q.kind === "yesno" || q.kind === "sweep") && (
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-outline" onClick={() => void submit("haan")}>
                हाँ
              </button>
              <button className="btn-outline" onClick={() => void submit("nahi")}>
                नहीं
              </button>
            </div>
          )}
          {q.kind === "enum" && (
            <div className="grid gap-2">
              <button className="btn-outline" onClick={() => void submit("haan theek pee raha")}>
                ठीक से पी रहा
              </button>
              <button className="btn-outline" onClick={() => void submit("kam pee raha")}>
                कम पी रहा
              </button>
              <button className="btn-outline" onClick={() => void submit("nahi pee raha")}>
                नहीं पी रहा
              </button>
            </div>
          )}
          {q.kind === "unit" && (
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-outline" onClick={() => void submit("fahrenheit")}>
                फ़ारेनहाइट
              </button>
              <button className="btn-outline" onClick={() => void submit("celsius")}>
                सेल्सियस
              </button>
            </div>
          )}
          {(q.kind === "number" || q.kind === "bp") && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (num.trim()) void submit(q.kind === "bp" ? num.replace(/\s*\/\s*/, " by ") : num);
              }}
            >
              <input
                className="min-h-tap flex-1 rounded-xl border-2 border-gray-200 px-3 text-lg"
                inputMode={q.kind === "bp" ? "text" : "decimal"}
                placeholder={q.kind === "bp" ? "120/80" : "जैसे 37.5"}
                value={num}
                onChange={(e) => setNum(e.target.value)}
                aria-label="जवाब"
              />
              <button className="btn-primary" type="submit">
                ठीक
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
