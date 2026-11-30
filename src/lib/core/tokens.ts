// Tokeniser and negation. No regex lookbehind anywhere (iOS Safari < 16.4 crashes on it).
// \p{M} is kept so Devanagari vowel signs stay inside their word.
const SPLIT = /[^\p{L}\p{N}\p{M}.\/]+/u;
const WORD = /[\p{L}\p{N}\p{M}.\/]+/gu;

function trimDots(t: string): string {
  let a = 0;
  let b = t.length;
  while (a < b && (t[a] === "." || t[a] === "/")) a++;
  while (b > a && (t[b - 1] === "." || t[b - 1] === "/")) b--;
  return t.slice(a, b);
}

export function tokenize(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .split(SPLIT)
    .map((t) => (t === "/" ? t : trimDots(t)))
    .filter((t) => t.length > 0);
}

export interface Tok {
  text: string; // lowercased
  start: number; // char offset in source
  end: number;
}

/** Tokens with character offsets into the original string (for verbatim evidence). */
export function tokenizeWithOffsets(s: string): Tok[] {
  const out: Tok[] = [];
  const lower = (s || "").toLowerCase();
  WORD.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WORD.exec(lower)) !== null) {
    let start = m.index;
    let end = m.index + m[0].length;
    let text = m[0];
    if (text !== "/") {
      while (start < end && (lower[start] === "." || lower[start] === "/")) start++;
      while (end > start && (lower[end - 1] === "." || lower[end - 1] === "/")) end--;
      text = lower.slice(start, end);
    }
    if (text) out.push({ text, start, end });
  }
  return out;
}

// The romanised filler "na" ("theek hai na") is deliberately NOT a negation.
export const NEG = new Set(["nahi", "nahin", "nhi", "nai", "no", "not", "नहीं", "नही", "ना-हीं"]);

export function hasNeg(tokens: string[]): boolean {
  return tokens.some((t) => NEG.has(t));
}

export function isNeg(t: string): boolean {
  return NEG.has(t);
}
