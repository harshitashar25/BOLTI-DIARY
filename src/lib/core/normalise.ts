// Transcript normalisation: Devanagari → romanised, cued number words → digits, unit words → units.
import { tokenizeWithOffsets } from "./tokens";
import {
  romaniseDevanagari,
  parseRunAt,
  isDigitToken,
  FRACTION_WORDS,
  MULTIPLIER_WORDS,
  POINT_WORDS,
} from "./numbers";

export const NUMBER_CUES = new Set([
  "kilo",
  "kg",
  "kilogram",
  "din",
  "mahine",
  "maheene",
  "mahina",
  "hafte",
  "degree",
  "digri",
  "taapmaan",
  "tapman",
  "temperature",
  "bp",
  "by",
  "point",
  "saadhe",
  "dhai",
  "dedh",
  "sawa",
  "paune",
  "sau",
  "ward",
  "saal",
]);

const UNIT_MAP: Record<string, string> = {
  kilo: "kg",
  kg: "kg",
  kilogram: "kg",
  kilos: "kg",
  celsius: "C",
  fahrenheit: "F",
  digri: "degree",
};

function fmt(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}

export function normaliseTranscript(s: string): string {
  const src = romaniseDevanagari(s || "").toLowerCase();
  const toks = tokenizeWithOffsets(src);
  const texts = toks.map((t) => t.text);
  let out = "";
  let cursor = 0;
  let i = 0;
  while (i < toks.length) {
    const run = parseRunAt(texts, i);
    if (run && run.end > i) {
      const slice = texts.slice(run.start, run.end);
      const hasWord = slice.some((x) => !isDigitToken(x));
      const before = texts[run.start - 1];
      const after = texts[run.end];
      const internalCue = slice.some(
        (x) => FRACTION_WORDS.has(x) || MULTIPLIER_WORDS.has(x) || POINT_WORDS.has(x),
      );
      const cued = NUMBER_CUES.has(before ?? "") || NUMBER_CUES.has(after ?? "") || internalCue;
      if (hasWord && cued) {
        out += src.slice(cursor, toks[run.start].start) + fmt(run.value);
        cursor = toks[run.end - 1].end;
        i = run.end;
        continue;
      }
      // not converted: emit unchanged, but still map units inside
    }
    const tk = toks[i];
    const unit = UNIT_MAP[tk.text];
    if (unit) {
      out += src.slice(cursor, tk.start) + unit;
      cursor = tk.end;
    }
    i++;
  }
  out += src.slice(cursor);
  return out.replace(/\s+/g, " ").trim();
}
