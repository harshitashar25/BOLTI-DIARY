"use client";
// Keyless live input: the browser's own speech recognition (Chrome / Edge, hi-IN).
// Used only when no Sarvam key is set, so the live demo works without keys.
// Note: Chrome sends this audio to Google's speech service, so the UI labels it "Browser STT (demo only)".

interface SRAlternative {
  transcript: string;
}
interface SRResult {
  isFinal: boolean;
  0: SRAlternative;
}
interface SREvent {
  resultIndex: number;
  results: { length: number; [i: number]: SRResult };
}
interface SR {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SRCtor = new () => SR;

function ctor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function browserSttAvailable(): boolean {
  return !!ctor();
}

export interface ListenHandle {
  /** Resolves with the final transcript ("" if nothing was heard). Rejects on permission/network errors. */
  result: Promise<string>;
  /** Stop listening now and resolve with what was heard so far. */
  stop: () => void;
  abort: () => void;
}

export function listenOnce(opts: {
  lang?: string;
  /** stop after this much silence once some speech was heard */
  silenceMs?: number;
  /** give up if nothing is heard at all */
  noSpeechMs?: number;
  maxMs?: number;
  onInterim?: (text: string) => void;
}): ListenHandle {
  const C = ctor();
  if (!C) {
    return {
      result: Promise.reject(new Error("stt_unavailable")),
      stop: () => undefined,
      abort: () => undefined,
    };
  }
  const rec = new C();
  rec.lang = opts.lang ?? "hi-IN";
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  const finals: string[] = [];
  let interim = "";
  let heard = false;
  let done = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  const timers: ReturnType<typeof setTimeout>[] = [];
  let resolveFn: (s: string) => void = () => undefined;
  let rejectFn: (e: Error) => void = () => undefined;

  const text = () => [...finals, interim].join(" ").replace(/\s+/g, " ").trim();
  const finish = () => {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    if (silenceTimer) clearTimeout(silenceTimer);
    resolveFn(text());
  };
  const armSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
      finish();
    }, opts.silenceMs ?? 2000);
  };

  const result = new Promise<string>((res, rej) => {
    resolveFn = res;
    rejectFn = rej;
  });

  rec.onresult = (e) => {
    heard = true;
    interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finals.push(r[0].transcript);
      else interim += r[0].transcript;
    }
    opts.onInterim?.(text());
    armSilence();
  };
  rec.onerror = (e) => {
    if (done) return;
    if (e.error === "no-speech" || e.error === "aborted") return finish();
    done = true;
    timers.forEach(clearTimeout);
    rejectFn(
      new Error(
        e.error === "not-allowed" || e.error === "service-not-allowed" ? "mic_unavailable" : `stt_${e.error}`,
      ),
    );
  };
  rec.onend = () => finish();

  timers.push(
    setTimeout(() => {
      if (!heard) {
        try {
          rec.stop();
        } catch {
          /* ignore */
        }
        finish();
      }
    }, opts.noSpeechMs ?? 8000),
  );
  timers.push(
    setTimeout(() => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
      finish();
    }, opts.maxMs ?? 60000),
  );

  try {
    rec.start();
  } catch (e) {
    done = true;
    rejectFn(e as Error);
  }

  return {
    result,
    stop: () => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
      setTimeout(finish, 600); // let the last final result arrive
    },
    abort: () => {
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
      finish();
    },
  };
}
