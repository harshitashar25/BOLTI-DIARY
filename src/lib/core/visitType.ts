import type { Role, VisitType } from "./types";
import { tokenize } from "./tokens";

const HBNC_KW = [
  "baby",
  "bachcha",
  "bachche",
  "navjaat",
  "wajan",
  "doodh",
  "naabhi",
  "nabhi",
  "din ka",
  "peela",
  "bukhaar",
  "saans",
  "jhatke",
];
const ANC_KW = [
  "garbh",
  "garbhvati",
  "pregnant",
  "mahine",
  "maheene",
  "bp",
  "sujan",
  "sir dard",
  "dhundhla",
  "khoon",
  "halchal",
  "iron",
];

function score(tokens: string[], kws: string[]): number {
  const joined = ` ${tokens.join(" ")} `;
  return kws.filter((k) => joined.includes(` ${k} `)).length;
}

export function scoreVisitType(text: string) {
  const t = tokenize(text);
  return { HBNC: score(t, HBNC_KW), ANC: score(t, ANC_KW) };
}

export function detectVisitType(text: string, role?: Role | null): VisitType | null {
  const s = scoreVisitType(text);
  if (s.HBNC >= 2 && s.HBNC - s.ANC >= 2) return "HBNC";
  if (s.ANC >= 2 && s.ANC - s.HBNC >= 2) return "ANC";
  if (role === "newborn") return "HBNC";
  if (role === "pregnant") return "ANC";
  if (s.HBNC > s.ANC) return "HBNC";
  if (s.ANC > s.HBNC) return "ANC";
  return null;
}
