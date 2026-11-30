// Hindi / Hinglish / English number words → numbers. Pure, no lookbehind.
import { tokenize } from "./tokens";

// Canonical romanised Hindi 0–99 with common spelling variants. First entry is canonical.
const HINDI: string[][] = [
  ["shunya", "sunya", "zero"],
  ["ek"],
  ["do"],
  ["teen", "tin"],
  ["char", "chaar"],
  ["paanch", "panch", "paach"],
  ["chhe", "chah", "chhah", "chhai", "chheh"],
  ["saat", "sat"],
  ["aath", "aat", "ath"],
  ["nau"],
  ["das", "dus", "dass"],
  ["gyarah", "gyaarah", "gyara", "gyaara"],
  ["barah", "baarah", "bara", "baara"],
  ["terah", "tera"],
  ["chaudah", "chauda", "chodah"],
  ["pandrah", "pandra", "pundrah"],
  ["solah", "sola"],
  ["satrah", "satra"],
  ["atharah", "athara", "attharah", "athaarah"],
  ["unnees", "unnis", "unees"],
  ["bees", "bis"],
  ["ikkees", "ikkis"],
  ["baees", "bais", "baais", "baaees"],
  ["teis", "teyis", "taees", "teees"],
  ["chaubees", "chaubis", "chobis"],
  ["pachchees", "pachees", "pachis", "pachhis", "pacchis"],
  ["chhabbees", "chhabbis", "chabbis"],
  ["sattaees", "sattais", "sataees"],
  ["atthaees", "atthais", "athais", "athaees"],
  ["untees", "untis", "unatis"],
  ["tees", "tis"],
  ["ikattees", "iktis", "ikatis", "ikattis"],
  ["battees", "battis", "batis"],
  ["taintees", "taintis", "tetis", "taitis"],
  ["chauntees", "chautis", "chauntis", "chontis"],
  ["paintees", "paintis", "petis", "paitis"],
  ["chhattees", "chhattis", "chattis"],
  ["saintees", "sentees", "sainteees", "saintis", "sentis", "saitis"],
  ["adtees", "artees", "adtis", "artis", "aratis", "adatis"],
  ["untaalees", "untalis", "untaalis", "unchalis"],
  ["chaalees", "chalis", "chaalis", "chalees"],
  ["iktaalees", "iktalis", "iktaalis"],
  ["bayaalees", "byalis", "bayalis", "bayaalis"],
  ["taintaalees", "tetalis", "taintalis"],
  ["chavaalees", "chawalis", "chavalis", "chauvalis"],
  ["paintaalees", "paintalis", "pentalis"],
  ["chhiyaalees", "chhiyalis", "chiyalis"],
  ["saintaalees", "saintalis", "sentalis"],
  ["adtaalees", "artalis", "adtalis", "artaalis"],
  ["unchaas", "unchas"],
  ["pachaas", "pachas"],
  ["ikyaavan", "ikyavan", "ikyawan"],
  ["baavan", "bawan", "bavan", "baawan"],
  ["tirpan", "tirepan"],
  ["chauvan", "chauwan", "chovan"],
  ["pachpan"],
  ["chhappan", "chappan"],
  ["sattaavan", "sattavan", "sattawan"],
  ["atthaavan", "atthavan", "athavan"],
  ["unsath", "unsaath"],
  ["saath", "sath"],
  ["iksath", "iksaath"],
  ["baasath", "basath"],
  ["tirsath", "tresath"],
  ["chaunsath", "chausath", "chonsath"],
  ["painsath", "pensath"],
  ["chhiyasath", "chhiyaasath"],
  ["sarsath", "sadsath"],
  ["adsath", "arsath"],
  ["unhattar"],
  ["sattar"],
  ["ikhattar"],
  ["bahattar"],
  ["tihattar"],
  ["chauhattar"],
  ["pachhattar", "pachattar"],
  ["chhihattar", "chihattar"],
  ["satattar", "sathattar", "sathhattar"],
  ["athhattar", "athattar"],
  ["unaasi", "unasi", "unyasi"],
  ["assi", "asi", "assee"],
  ["ikyaasi", "ikyasi"],
  ["bayaasi", "bayasi"],
  ["tiraasi", "tirasi"],
  ["chauraasi", "chaurasi"],
  ["pachaasi", "pachasi"],
  ["chhiyaasi", "chhiyasi"],
  ["sattaasi", "sattasi"],
  ["athaasi", "athasi", "atthasi"],
  ["navaasi", "navasi", "nawasi"],
  ["nabbe", "nabbey", "nabe"],
  ["ikyaanve", "ikyanve"],
  ["baanve", "banve"],
  ["tiraanve", "tiranve"],
  ["chauraanve", "chauranve"],
  ["pachaanve", "pachanve"],
  ["chhiyaanve", "chhiyanve"],
  ["sattaanve", "sattanve"],
  ["atthaanve", "atthanve"],
  ["ninyaanve", "ninyanve"],
];

export const HINDI_CANON: string[] = HINDI.map((v) => v[0]);

const EN_UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const EN_TEENS = [
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const EN_TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fourty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const EXACT = new Map<string, number>();
const LOOSE = new Map<string, number>();
const ENGLISH = new Map<string, number>();

function looseKey(w: string): string {
  let s = w.toLowerCase().replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u").replace(/w/g, "v");
  let out = "";
  for (const ch of s) if (out[out.length - 1] !== ch) out += ch;
  s = out;
  return s;
}

HINDI.forEach((variants, n) => {
  for (const v of variants) {
    if (!EXACT.has(v)) EXACT.set(v, n);
    const k = looseKey(v);
    if (!LOOSE.has(k)) LOOSE.set(k, n);
  }
});
EN_UNITS.forEach((w, n) => ENGLISH.set(w, n));
EN_TEENS.forEach((w, n) => ENGLISH.set(w, n + 10));
for (const [w, n] of Object.entries(EN_TENS)) ENGLISH.set(w, n);

// Devanagari digits and the word map (used for the Whisper fallback, which writes Devanagari).
const DEV_DIGITS = "०१२३४५६७८९";
const DEV_NUM: string[][] = [
  ["शून्य"],
  ["एक"],
  ["दो"],
  ["तीन"],
  ["चार"],
  ["पांच", "पाँच"],
  ["छह", "छः", "छे"],
  ["सात"],
  ["आठ"],
  ["नौ"],
  ["दस"],
  ["ग्यारह"],
  ["बारह"],
  ["तेरह"],
  ["चौदह"],
  ["पंद्रह", "पन्द्रह"],
  ["सोलह"],
  ["सत्रह"],
  ["अठारह"],
  ["उन्नीस"],
  ["बीस"],
  ["इक्कीस"],
  ["बाईस"],
  ["तेईस"],
  ["चौबीस"],
  ["पच्चीस"],
  ["छब्बीस"],
  ["सत्ताईस"],
  ["अट्ठाईस"],
  ["उनतीस"],
  ["तीस"],
  ["इकतीस"],
  ["बत्तीस"],
  ["तैंतीस"],
  ["चौंतीस"],
  ["पैंतीस"],
  ["छत्तीस"],
  ["सैंतीस"],
  ["अड़तीस"],
  ["उनतालीस"],
  ["चालीस"],
  ["इकतालीस"],
  ["बयालीस"],
  ["तैंतालीस"],
  ["चवालीस", "चौवालीस"],
  ["पैंतालीस"],
  ["छियालीस"],
  ["सैंतालीस"],
  ["अड़तालीस"],
  ["उनचास"],
  ["पचास"],
  ["इक्यावन"],
  ["बावन"],
  ["तिरपन"],
  ["चौवन"],
  ["पचपन"],
  ["छप्पन"],
  ["सत्तावन"],
  ["अट्ठावन"],
  ["उनसठ"],
  ["साठ"],
  ["इकसठ"],
  ["बासठ"],
  ["तिरसठ"],
  ["चौंसठ"],
  ["पैंसठ"],
  ["छियासठ"],
  ["सड़सठ"],
  ["अड़सठ"],
  ["उनहत्तर"],
  ["सत्तर"],
  ["इकहत्तर"],
  ["बहत्तर"],
  ["तिहत्तर"],
  ["चौहत्तर"],
  ["पचहत्तर"],
  ["छिहत्तर"],
  ["सतहत्तर"],
  ["अठहत्तर"],
  ["उन्यासी", "उनासी"],
  ["अस्सी"],
  ["इक्यासी"],
  ["बयासी"],
  ["तिरासी"],
  ["चौरासी"],
  ["पचासी"],
  ["छियासी"],
  ["सत्तासी"],
  ["अट्ठासी"],
  ["नवासी"],
  ["नब्बे"],
  ["इक्यानवे"],
  ["बानवे"],
  ["तिरानवे"],
  ["चौरानवे"],
  ["पचानवे"],
  ["छियानवे"],
  ["सत्तानवे"],
  ["अट्ठानवे"],
  ["निन्यानवे"],
];

/** Devanagari word → romanised word (numbers, fraction words and the key clinical vocabulary). */
export const DEVANAGARI_WORDS: Record<string, string> = (() => {
  const m: Record<string, string> = {};
  DEV_NUM.forEach((vs, n) => vs.forEach((v) => (m[v] = HINDI_CANON[n])));
  Object.assign(m, {
    सौ: "sau",
    हज़ार: "hazaar",
    हजार: "hazaar",
    साढ़े: "saadhe",
    साढे: "saadhe",
    ढाई: "dhai",
    डेढ़: "dedh",
    डेढ: "dedh",
    सवा: "sawa",
    पौने: "paune",
    पॉइंट: "point",
    पोइंट: "point",
    प्वाइंट: "point",
    दशमलव: "dasham",
    किलो: "kilo",
    डिग्री: "degree",
    दिन: "din",
    बुखार: "bukhaar",
    बुख़ार: "bukhaar",
    वज़न: "wajan",
    वजन: "wajan",
    दूध: "doodh",
    बच्चा: "bachcha",
    बच्चे: "bachche",
    बच्ची: "bachchi",
    तापमान: "taapmaan",
    साँस: "saans",
    सांस: "saans",
    तेज़: "tez",
    तेज: "tez",
    झटके: "jhatke",
    झटका: "jhatka",
    पीला: "peela",
    पीली: "peeli",
    पीलापन: "peelapan",
    नाभि: "naabhi",
    मवाद: "mavaad",
    लाल: "laal",
    सुस्त: "sust",
    ढीला: "dheela",
    छाती: "chhaati",
    धँसती: "dhansti",
    धंसती: "dhansti",
    धँस: "dhans",
    धंस: "dhans",
    गरम: "garam",
    गर्म: "garam",
    महीने: "mahine",
    महीना: "mahina",
    गर्भ: "garbh",
    गर्भवती: "garbhvati",
    बीपी: "bp",
    बाय: "by",
    सिर: "sir",
    दर्द: "dard",
    धुंधला: "dhundhla",
    खून: "khoon",
    ख़ून: "khoon",
    सूजन: "sujan",
    हलचल: "halchal",
    आयरन: "iron",
    गोली: "goli",
    पी: "pee",
    रहा: "raha",
    रही: "rahi",
    ठीक: "theek",
    वार्ड: "ward",
    कम: "kam",
    हाँ: "haan",
    हां: "haan",
    है: "hai",
    से: "se",
    में: "mein",
    वाली: "wali",
    वाले: "wale",
    बेबी: "baby",
    गई: "gayi",
    गयी: "gayi",
    घर: "ghar",
    आए: "aaye",
    आये: "aaye",
    अच्छे: "achhe",
    अच्छा: "achha",
    अच्छी: "achhi",
    पीता: "peeta",
    पीती: "peeti",
    स्तन: "stan",
    थोड़ा: "thoda",
    लग: "lag",
    पीले: "peele",
    पीलिया: "piliya",
    टेंपरेचर: "temperature",
    टेम्परेचर: "temperature",
        फ़ारेनहाइट: "fahrenheit",
    फारेनहाइट: "fahrenheit",
    सेल्सियस: "celsius",
  });
  return m;
})();

export function mapDevanagariDigits(s: string): string {
  let out = "";
  for (const ch of s) {
    const i = DEV_DIGITS.indexOf(ch);
    out += i >= 0 ? String(i) : ch;
  }
  return out;
}

const SAADHE = new Set(["saadhe", "sadhe", "saade", "sade", "saadhey"]);
const SAWA = new Set(["sawa", "sava", "savva"]);
const PAUNE = new Set(["paune", "pone", "paune"]);
const DHAI = new Set(["dhai", "dhaai", "dhaee", "adhai"]);
const DEDH = new Set(["dedh", "derh", "dedhh"]);
const SAU = new Set(["sau", "so", "hundred"]);
const HAZAAR = new Set(["hazaar", "hazar", "hajar", "thousand"]);
const POINT = new Set(["point", "dasham", "poin", "pt"]);

export const FRACTION_WORDS = new Set([...SAADHE, ...SAWA, ...PAUNE, ...DHAI, ...DEDH]);
export const MULTIPLIER_WORDS = new Set([...SAU, ...HAZAAR]);
export const POINT_WORDS = POINT;

const DIGITS_RE = /^\d+(\.\d+)?$/;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function isDigitToken(t: string): boolean {
  return DIGITS_RE.test(t);
}

/** Value of a single number word or digit token (0–99 for words), else null. */
export function wordValue(t: string): number | null {
  if (!t) return null;
  if (DIGITS_RE.test(t)) return Number(t);
  if (t === "so") return null; // "so" alone is too ambiguous as a number
  const e = EXACT.get(t);
  if (e !== undefined) return e;
  const en = ENGLISH.get(t);
  if (en !== undefined) return en;
  if (t.length >= 4) {
    const l = LOOSE.get(looseKey(t));
    if (l !== undefined) return l;
  }
  return null;
}

function isEnglish(t: string | undefined): boolean {
  return !!t && ENGLISH.has(t);
}

export function isNumberWord(t: string): boolean {
  return (
    wordValue(t) !== null || FRACTION_WORDS.has(t) || (MULTIPLIER_WORDS.has(t) && t !== "so") || POINT.has(t)
  );
}

/** Parse 0–99 (digits, Hindi word, or English tens+unit). */
function parseSimple(t: string[], i: number): { value: number; end: number } | null {
  const v = wordValue(t[i]);
  if (v === null) return null;
  if (EN_TENS[t[i]] !== undefined) {
    const u = ENGLISH.get(t[i + 1] ?? "");
    if (u !== undefined && u >= 1 && u <= 9) return { value: v + u, end: i + 2 };
  }
  return { value: v, end: i + 1 };
}

export interface NumberRun {
  value: number;
  start: number;
  end: number; // exclusive token index
}

/** Parse one number run starting at token i. */
export function parseRunAt(t: string[], i: number): NumberRun | null {
  let j = i;
  let frac = 0;
  if (SAADHE.has(t[j])) {
    frac = 0.5;
    j++;
  } else if (SAWA.has(t[j])) {
    frac = 0.25;
    j++;
  } else if (PAUNE.has(t[j])) {
    frac = -0.25;
    j++;
  }
  let base: number;
  if (DHAI.has(t[j])) {
    base = 2.5;
    j++;
  } else if (DEDH.has(t[j])) {
    base = 1.5;
    j++;
  } else if (SAU.has(t[j]) && t[j] !== "so") {
    base = 1; // "sau" alone = 100; multiplier applied below
  } else {
    const s = parseSimple(t, j);
    if (!s) return null;
    base = s.value;
    const firstWasEnglish = isEnglish(t[j]);
    j = s.end;
    // English "one forty" = 140 (BP style)
    if (firstWasEnglish && base >= 1 && base <= 9 && isEnglish(t[j])) {
      const nx = parseSimple(t, j);
      if (nx && nx.value >= 10 && nx.value <= 99) {
        base = base * 100 + nx.value;
        j = nx.end;
      }
    }
  }
  base += frac;
  if (SAU.has(t[j]) && t[j] !== "so") {
    base *= 100;
    j++;
    const rest = parseSimple(t, j);
    if (rest) {
      base += rest.value;
      j = rest.end;
    }
  } else if (HAZAAR.has(t[j])) {
    base *= 1000;
    j++;
    const rest = parseRunAt(t, j);
    if (rest && rest.value < 1000) {
      base += rest.value;
      j = rest.end;
    }
  }
  if (POINT.has(t[j]) && Number.isInteger(base)) {
    let k = j + 1;
    let digits = "";
    while (k < t.length) {
      const tk = t[k];
      if (/^\d+$/.test(tk)) {
        digits += tk;
        k++;
        break;
      }
      const v = wordValue(tk);
      if (v === null || !Number.isInteger(v)) break;
      if (v <= 9) {
        digits += String(v);
        k++;
        continue;
      }
      if (digits === "") {
        digits += String(v);
        k++;
      }
      break;
    }
    if (digits) {
      base = Number(`${base}.${digits}`);
      j = k;
    }
  }
  return { value: round3(base), start: i, end: j };
}

/** All number runs in a token list, left to right, non-overlapping. */
export function findRuns(t: string[]): NumberRun[] {
  const out: NumberRun[] = [];
  let i = 0;
  while (i < t.length) {
    const r = parseRunAt(t, i);
    if (r && r.end > i) {
      out.push(r);
      i = r.end;
    } else i++;
  }
  return out;
}

/** Map Devanagari digits and words to romanised tokens (no number conversion). */
export function romaniseDevanagari(s: string): string {
  const d = mapDevanagariDigits(s || "");
  return d.replace(/[\p{L}\p{M}]+/gu, (w) => DEVANAGARI_WORDS[w] ?? w);
}

function prepTokens(s: string): string[] {
  return tokenize(romaniseDevanagari(s));
}

/** Always converts: first number in the string, or null. */
export function parseNumberStrict(s: string): number | null {
  const r = findRuns(prepTokens(s));
  return r.length ? r[0].value : null;
}

/** Every number mentioned in the string. */
export function numbersIn(s: string): number[] {
  const toks = prepTokens(s);
  const out: number[] = [];
  for (const r of findRuns(toks)) out.push(r.value);
  // "140/90" style tokens
  for (const t of toks) {
    const m = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(t);
    if (m) out.push(Number(m[1]), Number(m[2]));
  }
  return out;
}

const BY = new Set(["by", "bai", "baay", "upon", "over", "/"]);

/** "X by Y", "X/Y", "one forty by ninety" → [sys, dia]. */
export function parseBP(s: string): [number, number] | null {
  const t = prepTokens(s);
  for (const tok of t) {
    const m = /^(\d{2,3})\/(\d{2,3})$/.exec(tok);
    if (m) return [Number(m[1]), Number(m[2])];
  }
  for (let k = 1; k < t.length - 1; k++) {
    if (!BY.has(t[k])) continue;
    let left: NumberRun | null = null;
    for (let st = Math.max(0, k - 6); st < k; st++) {
      const r = parseRunAt(t, st);
      if (r && r.end === k) {
        left = r;
        break;
      }
    }
    const right = parseRunAt(t, k + 1);
    if (left && right) return [left.value, right.value];
  }
  return null;
}
