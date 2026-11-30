"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import {
  answerFollowup,
  confirmVisit,
  manualEdit,
  rerunVisit,
  saveState,
  unseenRed,
} from "@/lib/client/runVisit";
import { getHealth } from "@/lib/client/api";
import { browserSttAvailable, listenOnce, type ListenHandle } from "@/lib/audio/browserStt";
import { parseYesNo } from "@/lib/core/followups";
import { getSetting } from "@/lib/client/settings";
import { getClip } from "@/lib/client/demo";
import { schemaFor, fieldDef } from "@/lib/core/schemas";
import { SyntheticBanner, Banner } from "@/components/Banner";
import { TopBar } from "@/components/TopBar";
import { RecordCard, SmallCard } from "@/components/RecordCard";
import { EvidenceSheet } from "@/components/EvidenceSheet";
import { HouseholdPicker } from "@/components/HouseholdPicker";
import { FollowupBubble } from "@/components/FollowupBubble";
import { playText, playPhrase, stopAudio } from "@/lib/audio/play";
import { providerBadge } from "@/components/format";
import type { VisitType } from "@/lib/core/types";

export default function ReviewPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const router = useRouter();
  const visit = useLiveQuery(() => db().visits.get(id), [id]);
  const bens = useLiveQuery(() => db().beneficiaries.toArray(), [], []);
  const [openField, setOpenField] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tts, setTts] = useState(false);
  const [overseas, setOverseas] = useState(false);
  const [saving, setSaving] = useState(false);
  const readKey = useRef("");
  const [browserStt, setBrowserStt] = useState(false);
  const [voiceConfirm, setVoiceConfirm] = useState("");
  const confirmStt = useRef<ListenHandle | null>(null);

  useEffect(() => {
    void getHealth().then((h) => {
      setTts(!!h?.keys.sarvam);
      setBrowserStt(!h?.keys.sarvam && browserSttAvailable());
    });
    void getSetting<boolean>("overseas", false).then(setOverseas);
    // Leaving this screen (e.g. to the Alert) silences any read-back or listening still running.
    return () => {
      confirmStt.current?.abort();
      stopAudio();
    };
  }, []);

  const s = visit?.state;
  const awaitingQuestions = !!s && (s.followupQueue.length > 0 || s.chipsNeeded);
  // A new red alert always goes first: no read-back or next question until it has been shown.
  const pendingAlert = !!visit && visit.status !== "confirmed" && unseenRed(visit).length > 0;

  useEffect(() => {
    if (pendingAlert) {
      stopAudio();
      router.push(`/alert/${id}`);
    }
  }, [pendingAlert, id, router]);

  // Read-back once follow-ups are done.
  useEffect(() => {
    if (!visit || !s || awaitingQuestions || pendingAlert || visit.status === "confirmed") return;
    const key = `${visit.id}:${s.readbackText}`;
    if (readKey.current === key) return;
    readKey.current = key;
    let cancelled = false;
    void (async () => {
      const h = await getHealth();
      if (cancelled) return;
      const useServerTts = !!h?.keys.sarvam && !visit.demoReplay;
      const m = await playText(s.readbackText, useServerTts);
      if (cancelled) return;
      if (m !== "none") await playPhrase("confirm_prompt");
      if (cancelled) return;
      // Live visit without a Sarvam key: listen for a spoken "हाँ" / "बदलें".
      if (visit.demoReplay || h?.keys.sarvam || !browserSttAvailable()) return;
      setVoiceConfirm("listening");
      const l = listenOnce({
        lang: "hi-IN",
        silenceMs: 1200,
        noSpeechMs: 7000,
        maxMs: 10000,
        onInterim: (t) => setVoiceConfirm(`heard:${t}`),
      });
      confirmStt.current = l;
      try {
        const said = await l.result;
        confirmStt.current = null;
        const low = said.toLowerCase();
        if (/badl|बदल/.test(low)) {
          setVoiceConfirm("");
          setOpenField(schemaFor(visit.type).fields.find((f) => s.fields[f.id]?.status !== "ok")?.id ?? null);
        } else if (
          parseYesNo(said) !== false &&
          (parseYesNo(said) === true || /sahi|सही|ठीक|theek/.test(low))
        ) {
          setVoiceConfirm(`heard:${said}`);
          setSaving(true);
          await confirmVisit(visit.id);
          setSaving(false);
          setVoiceConfirm("");
        } else setVoiceConfirm("");
      } catch {
        confirmStt.current = null;
        setVoiceConfirm("");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit?.id, s?.readbackText, awaitingQuestions, pendingAlert, visit?.status]);

  if (visit === undefined) return <p className="p-4">…</p>;
  if (!visit || !s)
    return (
      <main className="p-6 text-center">
        <p>रिकॉर्ड नहीं मिला।</p>
        <Link href="/" className="btn-primary mt-4">
          होम
        </Link>
      </main>
    );

  const clip = getClip(visit.demoClipId);
  const schema = schemaFor(visit.type);
  const b = s.beneficiary;
  const red = s.hits.filter((h) => h.severity === "red");
  const amber = s.hits.filter((h) => h.severity === "amber");
  const openDis = s.disagreements.filter((d) => {
    const ask = fieldDef(visit.type, d.fieldId)?.askId;
    return !ask || !s.asked.includes(ask);
  });
  const label = (fid: string) => fieldDef(visit.type, fid)?.labelHi ?? fid;
  const confirmed = visit.status === "confirmed";

  const afterChange = async () => {
    const v = await db().visits.get(id);
    if (v && unseenRed(v).length) router.push(`/alert/${id}`);
  };

  const def = openField ? fieldDef(visit.type, openField) : undefined;

  return (
    <>
      <SyntheticBanner />
      <TopBar title="रिकॉर्ड जाँचें" />
      <main className="mx-auto grid grid-cols-1 max-w-md gap-3 p-4 pb-40">
        <div className="flex flex-wrap gap-2 text-xs">
          {visit.demoReplay && <span className="chip bg-warn-light text-amber-900">▶ Demo replay</span>}
          {visit.extractor === "llm-result" && !visit.demoReplay && (
            <span className="chip bg-sky-100 text-sky-900">✨ AI-filled</span>
          )}
          {visit.extractor === "heuristic" && visit.sttProvider !== "manual" && (
            <span className="chip bg-gray-200 text-gray-800">Basic extraction</span>
          )}
          <span className="chip bg-brand-light text-brand-dark">
            🎙 {providerBadge(visit.sttProvider, visit.demoReplay)}
          </span>
          {confirmed && <span className="chip bg-brand text-white">✓ सेव</span>}
        </div>

        <section className="card">
          <div className="flex items-start gap-3">
            <span className="text-3xl" aria-hidden>
              {visit.type === "HBNC" ? "👶" : "🤰"}
            </span>
            <div className="flex-1">
              <p className="text-lg font-bold">{b ? b.labelHi : "परिवार नहीं चुना"}</p>
              <p className="text-sm text-gray-500">{b?.displayName ?? "—"}</p>
            </div>
          </div>
          {!confirmed && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button className="btn-outline text-sm" onClick={() => setPickerOpen(true)}>
                ग़लत परिवार? बदलें
              </button>
              <button
                className="btn-outline text-sm"
                onClick={async () => {
                  const t: VisitType = visit.type === "HBNC" ? "ANC" : "HBNC";
                  await rerunVisit(id, { visitType: t });
                  await afterChange();
                }}
                aria-label="विज़िट का प्रकार बदलें"
              >
                {visit.type} ⇄ {visit.type === "HBNC" ? "ANC" : "HBNC"}
              </button>
            </div>
          )}
        </section>

        {red.length > 0 && (
          <Link href={`/alert/${id}`} className="btn-danger w-full justify-start">
            ⛔ {red.length} ख़तरे के लक्षण – एएनएम को आज ही बताएँ →
          </Link>
        )}
        {amber.map((h) => (
          <Banner key={h.ruleId} tone="warn">
            <b>{h.messageHi}</b> <span className="text-xs">({h.ruleId})</span>
          </Banner>
        ))}
        {s.cannotCheck.length > 0 && (
          <Banner tone="warn">यह जाँच नहीं हो पाई: {s.cannotCheck.map(label).join(", ")}</Banner>
        )}
        {openDis.length > 0 && (
          <Banner tone="warn">दोबारा तसदीक़: {openDis.map((d) => label(d.fieldId)).join(", ")}</Banner>
        )}

        {!confirmed && (
          <FollowupBubble
            visit={visit}
            demoAnswers={visit.demoReplay ? (clip?.followups ?? []) : null}
            liveMic={!visit.demoReplay}
            paused={pendingAlert}
            browserStt={browserStt}
            allowOverseas={overseas}
            onAnswer={async (qid, a) => {
              await answerFollowup(id, qid, a);
              await afterChange();
            }}
            onChip={async (fid) => {
              await manualEdit(id, fid, true, "chip");
              await afterChange();
            }}
            onChipsDone={async () => {
              const v = await db().visits.get(id);
              if (v) await saveState(id, { ...v.state, chipsNeeded: false });
            }}
          />
        )}

        <RecordCard
          type={visit.type}
          fields={s.fields}
          onFieldTap={(fid) => !confirmed && setOpenField(fid)}
        />

        <SmallCard
          title="ड्यू-लिस्ट अपडेट (Due list)"
          rows={[
            ["लाभार्थी", b?.id ?? "—"],
            ["यह विज़िट", confirmed ? "✓ हो गई" : "हाँ के बाद ✓"],
            [
              "अगली विज़िट",
              String(
                (visit.type === "HBNC" ? s.fields.next_due_date?.value : s.fields.nextDueDate?.value) ?? "—",
              ),
            ],
            ["प्रकार", visit.type],
          ]}
        />
        {red.length > 0 && (
          <SmallCard
            title="रेफ़रल लॉग (Referral)"
            rows={[
              ["कारण", red.map((h) => h.ruleId).join(", ")],
              ["कहाँ", "ANM / PHC"],
              ["स्थिति", "दर्ज (logged)"],
            ]}
          />
        )}
        <p className="text-center text-xs text-gray-500">
          🎤 बोला गया · ⚙ अपने-आप · ✍ हाथ से · {schema.fields.length + schema.derived.length} खाने
        </p>
      </main>

      {!awaitingQuestions && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 p-3 shadow-2xl no-print">
          <div className="mx-auto max-w-md">
            {confirmed ? (
              <div className="grid gap-2">
                <p className="text-center text-lg font-bold text-brand">✓ सेव हो गया · आवाज़ मिटा दी गई</p>
                <div className="grid grid-cols-3 gap-2">
                  <Link href="/" className="btn-primary">
                    होम
                  </Link>
                  <Link href="/anm" className="btn-outline">
                    ANM
                  </Link>
                  <Link href={`/print/${id}`} className="btn-outline">
                    छाप लें
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid gap-2">
                <button
                  className="min-h-tap text-left text-base font-semibold"
                  onClick={() => void playText(s.readbackText, tts && !visit.demoReplay)}
                >
                  🔊 {s.readbackText}
                </button>
                {voiceConfirm && (
                  <p
                    className="rounded-xl bg-brand-light p-2 text-center font-semibold text-brand-dark"
                    aria-live="polite"
                  >
                    🎤{" "}
                    {voiceConfirm.startsWith("heard:") && voiceConfirm.length > 6
                      ? `“${voiceConfirm.slice(6)}”`
                      : "“हाँ” या “बदलें” बोलिए…"}
                  </p>
                )}
                <div className="grid grid-cols-[2fr_1fr_1fr] gap-2">
                  <button
                    className="btn-primary min-h-[64px] text-2xl"
                    disabled={saving || !b}
                    onClick={async () => {
                      setSaving(true);
                      await confirmVisit(id);
                      setSaving(false);
                    }}
                  >
                    हाँ
                  </button>
                  <button
                    className="btn-outline min-h-[64px]"
                    onClick={() =>
                      setOpenField(
                        schema.fields.find((f) => s.fields[f.id]?.status !== "ok")?.id ?? schema.fields[0].id,
                      )
                    }
                  >
                    बदलें
                  </button>
                  <Link href={`/print/${id}`} className="btn-outline min-h-[64px] text-sm">
                    छाप लें
                  </Link>
                </div>
                {!b && <p className="text-center text-sm text-danger">पहले परिवार चुनिए</p>}
              </div>
            )}
          </div>
        </div>
      )}

      <EvidenceSheet
        open={!!openField}
        onClose={() => setOpenField(null)}
        def={def}
        field={openField ? s.fields[openField] : undefined}
        transcriptRaw={visit.transcriptRaw}
        transcriptNorm={visit.transcriptNorm}
        sttProvider={visit.sttProvider}
        demo={visit.demoReplay}
        clipSource={clip?.source}
        onSave={async (v) => {
          if (!openField) return;
          await manualEdit(id, openField, v);
          await afterChange();
        }}
      />
      <HouseholdPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        beneficiaries={bens}
        onPick={async (nb) => {
          setPickerOpen(false);
          await rerunVisit(id, { beneficiaryId: nb.id });
          await afterChange();
        }}
      />
    </>
  );
}
