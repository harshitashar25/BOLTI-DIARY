# Bolti Diary – बोलो विज़िट, भर गया रिकॉर्ड

An ASHA speaks about a home visit for up to ~45 s in Hindi or Hinglish. Bolti Diary transcribes it, fills only what she actually said into an **HBNC** (newborn) or **ANC** (antenatal) record, asks at most 3 spoken follow-up questions, runs **fixed rules (never the AI)** for danger signs, shows and speaks a red alert with one-tap call / WhatsApp to the ANM, reads a short summary back, and saves when she taps **"हाँ"**.

> ⚠ **डेमो: सिर्फ़ नकली (synthetic) डेटा.** Demo thresholds; production must use official HBNC/ANC module values.

| Home | Demo Mode |
|---|---|
| ![Home](docs/screenshots/home.png) | ![Demo sheet](docs/screenshots/demo-sheet.png) |

---

## 1. Run with one command, no keys

```bash
docker compose up --build
```

Open <http://localhost:3000>, tap **▶ DEMO MODE → Clip A**. No `.env`, no keys, no microphone and no network are needed for Demo Mode. `GET /api/health` reports which keys are set (booleans only).

The live microphone needs a secure context: **HTTPS or `localhost`**.

Local dev without Docker: `npm ci && npm run dev` (Node 20+). Tests: `npm test`. Types: `npx tsc --noEmit`. Eval: `npm run eval`.

## 2. Optional live mode

```bash
cp .env.example .env    # then set SARVAM_API_KEY
docker compose up --build
```

One Sarvam key covers speech-to-text (`saaras:v4`, `translit` mode), extraction (`sarvam-105b` via the OpenAI-compatible endpoint) and text-to-speech (`bulbul:v3`). Any OpenAI-compatible LLM can be used instead via `LLM_API_KEY` + `LLM_BASE_URL` + `LLM_MODEL`. Every key is optional: a missing key returns HTTP 503 `{"error":"key_not_set"}` and the UI says *"Key not set – Demo Mode chalaiye"*. If the LLM is not set, the app uses the built-in keyless extractor and shows a **Basic extraction** badge.

**Live mic without any key:** in Chrome/Edge the mic falls back to the browser's own speech recognition (`hi-IN`) for the visit, the follow-up answers and the spoken "हाँ". It is labelled *Browser STT (Chrome, demo only)*; note that Chrome sends that audio to Google's speech service, so it is for demos with synthetic data only. Step-by-step recording guide: [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

When a Sarvam key is set (live mode), the synthetic-data banner and the DEMO MODE button are hidden; without a key they are always shown.

Pre-recorded prompts: `SARVAM_API_KEY=… npm run make-audio` writes `public/audio/<id>.wav` and `manifest.json`. All 29 phrases are generated with Sarvam `bulbul:v3` and committed; without them the app falls back to the browser's `speechSynthesis`. Text is always shown on screen too.

## 3. 60-second demo

1. Home → **▶ DEMO MODE** → **Clip A** (Sunita, Ward 3, 7-day newborn). The waveform plays and the transcript types out.
2. Review shows the HBNC record; temperature was not said, so the app asks **"बच्चे का तापमान कितना था?"** → answer *"saadhe saintees"* (37.5).
3. A full-red **Alert** opens: **HBNC-N08** (raised temperature + birth weight 2.4 kg) then **HBNC-N01** (fever). It speaks the alert; buttons call or WhatsApp the ANM; the referral is stamped.
4. **आगे बढ़ें** → read-back *"सुनीता कुमारी, 7 दिन, वज़न 2.3 किलो, तापमान 37.5 डिग्री। यह सही है?"* → **हाँ**. The record is saved, its audio deleted, the due list updated.
5. **ANM** dashboard: KPIs, alert list (acknowledge / WhatsApp), CSV/JSON export. **छाप लें** opens the A4 register print view.

Other clips: **A-short** (signs not mentioned → exactly 3 questions: temperature, breathing, sweep), **A2** (no ward → "कौन सी सुनीता?" sheet, auto-picks Ward 3 after 1.5 s), **B** (ANC, Meena, 8 months, BP 110/80 → no questions, no alert), **C** (noise → re-prompt, then "Clip A से दोबारा").

## 4. Architecture

```
 mic ─► capture/VAD ─► 16 kHz WAV ─► /api/transcribe (Sarvam STT; Whisper only if opted-in)
                                         │ offline / failure → pendingAudio queue (retry with backoff)
                                         ▼
                 transcript ─► /api/extract (LLM, temp 0, JSON) ──┐  503 / failure
                                                                  ▼
 src/lib/core (pure TypeScript, shared by live, demo, tests and eval)
   normalise → resolve beneficiary → visit type → extraction (LLM result or heuristic)
   → EVIDENCE CHECK → cross-check vs heuristic → derive → validate → follow-ups → RULES → read-back
                                         ▼
        Review (evidence per field) · Alert (red, spoken) · हाँ → Dexie (IndexedDB) · ANM · Print
```

**The LLM only extracts; code verifies; rules decide; the ASHA confirms.** Where the LLM leaves a field empty, the rule-based extractor's value is used only if it passes the same verbatim-evidence check (flag `rules_fill`); an explicit LLM value is never overwritten.

| Module (`src/lib/core`) | Role |
|---|---|
| `tokens.ts` | Tokeniser (keeps Devanagari vowel signs), negation set. No regex lookbehind anywhere (iOS < 16.4). |
| `numbers.ts` | Hindi 0–99 + English number words, *saadhe/dhai/dedh/sawa/paune*, *sau/hazaar*, "point" decimals, Devanagari digits and words, `parseBP`. |
| `normalise.ts` | Converts number words to digits **only** next to a cue (kilo, din, degree, bp, by, ward…), so "bata do" stays text. |
| `resolve.ts` | Beneficiary from name (Jaro-Winkler + phonetic key) and ward. The LLM never picks the person. |
| `visitType.ts` | HBNC vs ANC from keywords, else the beneficiary's role; manual switch on Review. |
| `heuristic.ts` | Keyless extractor; negation within the span or the next 3 tokens, stopping at a comma or another sign. |
| `evidence.ts` | Every value must quote verbatim transcript words; numbers must be in the quote; booleans must match negation. Otherwise nulled + flagged. |
| `crosscheck.ts` | If the heuristic finds a danger sign the LLM didn't, ask again ("दोबारा तसदीक़"). Never changes a value. |
| `derive.ts` | Age, HBNC visit day (3/7/14/21/28/42), next due date, gestation-week range, trimester, identity fields. |
| `validate.ts` | Ranges, Fahrenheit suspicion (suggests °C, never applies it), contradictions, low confidence. |
| `followups.ts` | One queue, max 3: unit → disagreements → temp → feeding → breathing → sweep → weight (ANC: bp → months → headache/vision → bleeding → swelling). |
| `rules.ts` + `rules/rules.json` | 17 deterministic rules (`demo-0.2`); unusable fields go to "यह जाँच नहीं हो पाई". |
| `readback.ts` | ≤ 120-char Devanagari template. Never says "सब ठीक है". |
| `pipeline.ts` | The orchestration above, pure and deterministic. |

## 5. Field accounting (honest)

| Record | Fields | Spoken by the ASHA | Derived in code |
|---|---|---|---|
| HBNC visit | 31 | 15 possible (typically 5–8 said) | 16 |
| ANC visit | 24 | 12 possible (typically 5–8 said) | 12 |
| Due-list update | 7 | 0 | 7 |
| Referral log (red alerts only) | 8 | 0 | 8 |

So one HBNC visit with an alert produces **46 structured fields across 3 records**, of which typically 5–8 come from speech and the rest are derived (identity, dates, schedule, referral).

## 6. Evaluation

`npm run eval` runs 32 synthetic cases (`eval/cases.jsonl`: clean Hinglish, negation, hedging, Fahrenheit, 37.4/37.5 and 139/89 boundaries, missing signs, two prompt-injection cases, noisy-short, ANC BP 150/95, Devanagari Whisper-style text). `EVAL_LLM=1 npm run eval` adds the LLM row (needs a key).

| extractor | cases | fieldAccuracy | redRecall | redPrecision | unsafeMiss | failing cases |
|---|---|---|---|---|---|---|
| heuristic | 32 | 98.7% | 100.0% | 95.8% | 0 | hbnc-hard-eyes |
| LLM (sarvam-105b) + rule gap-fill | 32 | 97.4% | 95.7% | 95.7% | 0 | hbnc-conv, hbnc-hard-eyes |

Caveat: the cases were written by the same team as the heuristic, so the heuristic row is optimistic. The one failure is a deliberate hard case: "aankhein peeli" (yellow eyes) over-triggers the yellow palms/soles sign — a false alarm, not a miss.

Unit tests: `npm test` (Vitest, 95 tests across every core module, the API helpers, audio maths and `pipeline.demo.test.ts`, which replays every clip JSON and checks its `expected` block).

## 7. Safety and privacy (DPDP-aligned design, not a legal claim)

- **Synthetic data only**; a banner says so on every screen.
- **Raw audio is deleted when the record is confirmed** (it is kept in IndexedDB only until then, so a failed upload can be retried).
- **No server database.** Records live in the browser (Dexie/IndexedDB); the server is a stateless proxy.
- **No personal data in logs**: server logs are `{route, status, latencyMs, provider}` only; the client debug ring buffer stores event names only.
- The keyless **Browser STT** demo path uses Chrome's speech service (outside India); it is used only when no Sarvam key is set and is labelled on screen.
- **Overseas fallback is off by default**; turning it on shows "audio leaves India".
- Consent is asked before the first microphone use; rate limit 40/min per IP and 120/min global; strict CSP in production.
- Alerts never diagnose or advise treatment: the action is always **"एएनएम को आज ही बताएँ / रेफ़र करें"**.
- **Demo thresholds; production must use official HBNC/ANC module values.**

## 8. Limitations

- `/anm` reads **this browser's** data only; production would sync to a server.
- Accuracy on real rural audio is **untested**; all demo clips are **scripted – not captured** (each record shows its source).
- Live Sarvam STT, TTS and `sarvam-105b` extraction were exercised end to end with Sarvam-generated Hindi audio (not a real ASHA recording).
- `sarvam-105b` occasionally returns every field empty; the server retries once, and empty fields are then gap-filled by the rule-based extractor (same evidence check) or asked as follow-ups.
- The keyless heuristic understands common romanised phrasings, not every dialect.

## 9. Sources

- 10.40 lakh ASHAs: government factsheet (NewKerala, Sep 2026)
- ASHAs juggle up to 7 apps: New Lines Magazine
- CAMS 2022-23: ~20% rural email use: ThePrint
- Sarvam AI API docs and pricing (speech-to-text, text-to-speech, chat completions)

## 10. Credits and licences

Original code written for this prototype (no template repo). Built with Next.js 14, React 18, Tailwind CSS 3, Dexie 4, Zod and Vitest (MIT). Fonts: Noto Sans Devanagari and Inter via `@fontsource` (SIL Open Font License 1.1), bundled locally with no runtime font requests.
