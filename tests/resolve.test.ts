import { describe, it, expect } from "vitest";
import { resolveBeneficiary, phoneticKey, jaroWinkler } from "@/lib/core/resolve";
import { buildSeed } from "@/lib/core/seedData";
import { normaliseTranscript } from "@/lib/core/normalise";

const bens = buildSeed("2026-11-30").beneficiaries;
const R = (s: string) => resolveBeneficiary(normaliseTranscript(s), bens);

describe("resolve", () => {
  it("Meena is unique", () => expect(R("Meena ke ghar gayi thi").beneficiaryId).toBe("pw-0301"));
  it("Ward 3 wali Sunita selects ward 3", () =>
    expect(R("Ward 3 wali Sunita ke ghar gayi").beneficiaryId).toBe("nb-0102"));
  it("Sunita ke ghar → ambiguity of 2", () => {
    const r = R("Sunita ke ghar gayi, baby saat din ka hai");
    expect(r.beneficiaryId).toBeNull();
    expect(r.ambiguity.map((a) => a.beneficiaryId).sort()).toEqual(["nb-0102", "pw-0201"]);
    expect(r.ambiguity[0].labelHi).toMatch(/वार्ड/);
  });
  it("unknown name → none", () => {
    const r = R("Kamla ke ghar gayi");
    expect(r.beneficiaryId).toBeNull();
    expect(r.ambiguity).toEqual([]);
  });
  it("Sunita / Suneeta / सुनीता", () => {
    expect(phoneticKey("Suneeta")).toBe(phoneticKey("sunita"));
    expect(R("ward 5 wali Suneeta").beneficiaryId).toBe("pw-0201");
    expect(R("वार्ड 3 वाली सुनीता").beneficiaryId).toBe("nb-0102");
  });
  it("jaro-winkler sanity", () => {
    expect(jaroWinkler("martha", "marhta")).toBeCloseTo(0.961, 2);
  });
});
