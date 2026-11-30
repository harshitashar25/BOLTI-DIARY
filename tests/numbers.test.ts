import { describe, it, expect } from "vitest";
import { parseNumberStrict, parseBP, numbersIn, mapDevanagariDigits } from "@/lib/core/numbers";
import { normaliseTranscript } from "@/lib/core/normalise";

describe("numbers", () => {
  it("do point teen kilo = 2.3 kg", () => {
    expect(parseNumberStrict("do point teen kilo")).toBe(2.3);
    expect(normaliseTranscript("do point teen kilo")).toBe("2.3 kg");
  });
  it("saadhe saintees = 37.5", () => expect(parseNumberStrict("saadhe saintees")).toBe(37.5));
  it("ek sau dus = 110", () => expect(parseNumberStrict("ek sau dus")).toBe(110));
  it("strict assi = 80", () => expect(parseNumberStrict("assi")).toBe(80));
  it("dhai = 2.5, dedh = 1.5, sawa do = 2.25, paune teen = 2.75", () => {
    expect(parseNumberStrict("dhai")).toBe(2.5);
    expect(parseNumberStrict("dedh kilo")).toBe(1.5);
    expect(parseNumberStrict("sawa do")).toBe(2.25);
    expect(parseNumberStrict("paune teen")).toBe(2.75);
  });
  it("one forty by ninety = [140, 90]", () => expect(parseBP("one forty by ninety")).toEqual([140, 90]));
  it("BP forms", () => {
    expect(parseBP("ek sau dus by assi")).toEqual([110, 80]);
    expect(parseBP("bp 150/95 hai")).toEqual([150, 95]);
    expect(parseBP("140 by 90")).toEqual([140, 90]);
  });
  it("Devanagari digits and words", () => {
    expect(mapDevanagariDigits("३७.५")).toBe("37.5");
    expect(parseNumberStrict("वजन २.३ किलो")).toBe(2.3);
    expect(parseNumberStrict("साढ़े सैंतीस")).toBe(37.5);
    expect(normaliseTranscript("बच्चा सात दिन का")).toBe("bachcha 7 din का");
  });
  it("2.3 kilo and digit runs", () => {
    expect(parseNumberStrict("2.3 kilo")).toBe(2.3);
    expect(numbersIn("saat din ka, 2.3 kg")).toEqual([7, 2.3]);
  });
  it("english compounds and hundreds", () => {
    expect(parseNumberStrict("forty five")).toBe(45);
    expect(parseNumberStrict("ek sau do degree")).toBe(102);
    expect(parseNumberStrict("sau degree")).toBe(100);
  });
  it("normaliseTranscript leaves uncued number words alone", () => {
    expect(normaliseTranscript("bata do")).toBe("bata do");
    expect(normaliseTranscript("ek baar")).toBe("ek baar");
    expect(normaliseTranscript("saat din")).toBe("7 din");
    expect(normaliseTranscript("BP ek sau dus by assi")).toBe("bp 110 by 80");
    expect(normaliseTranscript("aath maheene ka garbh")).toBe("8 maheene ka garbh");
    expect(normaliseTranscript("100 fahrenheit")).toBe("100 F");
  });
});
