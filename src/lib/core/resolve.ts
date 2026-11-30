// Beneficiary resolution: fuzzy name + ward. The LLM never decides the beneficiary.
import type { Beneficiary, ResolveResult } from "./types";
import { tokenize } from "./tokens";

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const A = Array.from(a);
  const B = Array.from(b);
  const win = Math.max(0, Math.floor(Math.max(A.length, B.length) / 2) - 1);
  const am = new Array(A.length).fill(false);
  const bm = new Array(B.length).fill(false);
  let matches = 0;
  for (let i = 0; i < A.length; i++) {
    const lo = Math.max(0, i - win);
    const hi = Math.min(i + win + 1, B.length);
    for (let j = lo; j < hi; j++) {
      if (bm[j] || A[i] !== B[j]) continue;
      am[i] = bm[j] = true;
      matches++;
      break;
    }
  }
  if (!matches) return 0;
  let k = 0;
  let trans = 0;
  for (let i = 0; i < A.length; i++) {
    if (!am[i]) continue;
    while (!bm[k]) k++;
    if (A[i] !== B[k]) trans++;
    k++;
  }
  const m = matches;
  const jaro = (m / A.length + m / B.length + (m - trans / 2) / m) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, A.length, B.length); i++) {
    if (A[i] === B[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

const VOWEL = new Set(["a", "e", "i", "o", "u"]);

export function phoneticKey(s: string): string {
  let x = s.toLowerCase().replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u");
  x = x.replace(/w/g, "v").replace(/sh/g, "s").replace(/ph/g, "f");
  let out = "";
  for (let i = 0; i < x.length; i++) {
    const ch = x[i];
    if (ch === "h" && i > 0 && /[a-z]/.test(x[i - 1]) && !VOWEL.has(x[i - 1])) continue;
    out += ch;
  }
  let d = "";
  for (const ch of out) if (d[d.length - 1] !== ch) d += ch;
  return d;
}

function nameScore(windows: string[], names: string[]): number {
  let best = 0;
  for (const w of windows) {
    if (w.length < 3) continue;
    for (const n of names) {
      const nl = n.toLowerCase();
      if (!nl) continue;
      if (phoneticKey(w) === phoneticKey(nl)) return 1;
      best = Math.max(best, jaroWinkler(w, nl));
    }
  }
  return best;
}

// Common Hindi/Hinglish function words never count as name candidates ("mein" ~ "mina").
const STOP = new Set([
  "mein",
  "main",
  "me",
  "hai",
  "hain",
  "tha",
  "thi",
  "the",
  "ke",
  "ki",
  "ka",
  "ko",
  "se",
  "par",
  "aur",
  "nahi",
  "gayi",
  "gaya",
  "gai",
  "ghar",
  "wali",
  "wala",
  "vali",
  "baby",
  "bachcha",
  "bachche",
  "raha",
  "rahi",
  "theek",
  "thoda",
  "lag",
  "ward",
  "din",
  "kilo",
  "wajan",
  "doodh",
  "saans",
  "tez",
  "peela",
  "sust",
  "mavaad",
  "naabhi",
  "bhi",
  "abhi",
  "kuch",
  "sab",
  "haan",
  "dekha",
  "mila",
  "pee",
  "garam",
]);

export function extractWard(normText: string): number | null {
  const m = /ward\s*(\d+)/.exec(normText.toLowerCase());
  return m ? Number(m[1]) : null;
}

export function resolveBeneficiary(normText: string, beneficiaries: Beneficiary[]): ResolveResult {
  const ward = extractWard(normText);
  const toks = tokenize(normText);
  const windows: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (STOP.has(toks[i]) || /\d/.test(toks[i])) continue;
    windows.push(toks[i]);
    if (i + 1 < toks.length && !STOP.has(toks[i + 1]) && !/\d/.test(toks[i + 1]))
      windows.push(`${toks[i]} ${toks[i + 1]}`);
  }
  const scored = beneficiaries
    .map((b) => {
      const ns = nameScore(windows, [b.displayName, b.motherName ?? "", ...b.aliases]);
      const score = 0.75 * ns + 0.25 * (ward !== null && ward === b.ward ? 1 : 0);
      return { b, nameScore: ns, score };
    })
    .sort((x, y) => y.score - x.score);
  const scores = scored.map((s) => ({ beneficiaryId: s.b.id, nameScore: s.nameScore, score: s.score }));
  const top = scored[0];
  const second = scored[1];
  if (!top) return { beneficiaryId: null, ambiguity: [], ward, scores };
  const gap = top.score - (second?.score ?? 0);
  if (top.score >= 0.8 && gap >= 0.15) return { beneficiaryId: top.b.id, ambiguity: [], ward, scores };
  const strong = scored.filter((s) => s.nameScore >= 0.85);
  if (strong.length >= 2) {
    return {
      beneficiaryId: null,
      ambiguity: strong
        .slice(0, 3)
        .map((s) => ({ beneficiaryId: s.b.id, labelHi: s.b.labelHi, score: s.score })),
      ward,
      scores,
    };
  }
  // A single strong, unique name match is accepted even when no ward was said.
  if (strong.length === 1 && strong[0] === top)
    return { beneficiaryId: top.b.id, ambiguity: [], ward, scores };
  return { beneficiaryId: null, ambiguity: [], ward, scores };
}
