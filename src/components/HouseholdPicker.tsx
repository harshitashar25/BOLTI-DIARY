"use client";
import { useMemo, useState } from "react";
import type { Beneficiary } from "@/lib/core/types";
import { jaroWinkler, phoneticKey } from "@/lib/core/resolve";
import { Sheet } from "./Sheet";

/** Read-only fuzzy search over romanised and Devanagari names. */
export function HouseholdPicker({
  open,
  onClose,
  beneficiaries,
  onPick,
  title = "परिवार चुनिए",
}: {
  open: boolean;
  onClose: () => void;
  beneficiaries: Beneficiary[];
  onPick: (b: Beneficiary) => void;
  title?: string;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return beneficiaries;
    return beneficiaries
      .map((b) => {
        const names = [
          b.displayName,
          b.displayNameHi,
          b.motherName ?? "",
          b.motherNameHi ?? "",
          ...b.aliases,
          `ward ${b.ward}`,
        ];
        const score = Math.max(
          ...names.map((n) => {
            const nl = n.toLowerCase();
            if (!nl) return 0;
            if (nl.includes(s)) return 1;
            if (phoneticKey(nl) === phoneticKey(s)) return 1;
            return Math.max(...nl.split(/\s+/).map((w) => jaroWinkler(w, s)));
          }),
        );
        return { b, score };
      })
      .filter((x) => x.score >= 0.75)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.b);
  }, [q, beneficiaries]);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <input
        className="mb-3 min-h-tap w-full rounded-xl border-2 border-gray-200 px-3 text-lg"
        placeholder="नाम खोजें / search (Sunita, सुनीता)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="नाम खोजें"
      />
      <ul className="grid gap-2">
        {list.map((b) => (
          <li key={b.id}>
            <button className="btn-outline w-full justify-between text-left" onClick={() => onPick(b)}>
              <span>{b.labelHi}</span>
              <span className="text-xs text-gray-500">{b.role === "newborn" ? "HBNC" : "ANC"}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="text-gray-500">कोई नहीं मिला</li>}
      </ul>
    </Sheet>
  );
}
