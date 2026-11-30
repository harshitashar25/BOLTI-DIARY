"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { markAlerted } from "@/lib/client/runVisit";
import { AlertView } from "@/components/AlertView";
import { playPhrase, stopAudio } from "@/lib/audio/play";
import { ANM } from "@/lib/core/seedData";
import { telLink, waAlertLink } from "@/lib/core/share";

export default function AlertPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const router = useRouter();
  const visit = useLiveQuery(() => db().visits.get(id), [id]);
  const referrals = useLiveQuery(() => db().referrals.where("visitId").equals(id).toArray(), [id], []);
  const played = useRef(false);

  const red = visit?.hits.filter((h) => h.severity === "red") ?? [];
  const top = red[0];

  useEffect(() => {
    if (visit && !red.length) router.replace(`/review/${id}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit, red.length]);

  useEffect(() => {
    if (!visit || !red.length || played.current) return;
    played.current = true;
    void markAlerted(
      id,
      red.map((h) => h.ruleId),
    );
    stopAudio(); // nothing else may talk over the alert
    if (top?.audioId) void playPhrase(top.audioId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit]);

  if (!visit) return <p className="p-4">…</p>;
  if (!red.length) return null;
  const b = visit.state.beneficiary;
  const name = b ? (b.motherNameHi ?? b.displayNameHi) : "लाभार्थी";
  const ward = b ? String(b.ward) : "?";
  const age = visit.fields.age_days?.value;
  const firstRef = referrals.sort((a, c) => a.createdAt - c.createdAt)[0];
  const stamp = firstRef
    ? new Date(firstRef.createdAt).toLocaleString("hi-IN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "numeric",
        month: "short",
      })
    : null;

  return (
    <AlertView
      hits={red}
      name={name}
      ward={ward}
      stampAt={stamp}
      telHref={telLink(ANM.phone)}
      waHref={waAlertLink(ANM.phone, {
        name,
        ward,
        ageDays: visit.type === "HBNC" && typeof age === "number" ? age : null,
        reasons: red.map((h) => h.messageHi),
      })}
      onReplay={() => top?.audioId && void playPhrase(top.audioId)}
      onContinue={() => router.push(`/review/${id}`)}
    />
  );
}
