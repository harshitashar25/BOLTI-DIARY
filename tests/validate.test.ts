import { describe, it, expect } from "vitest";
import { validateRecord } from "@/lib/core/validate";
import type { RecordFields, FieldValue } from "@/lib/core/types";

const f = (value: FieldValue, confidence = 0.95, evidence: string | null = "x") => ({
  value,
  confidence,
  evidence,
  source: "speech" as const,
  status: "ok" as const,
  flags: [] as string[],
});

describe("validate", () => {
  it("weight range", () => {
    expect(validateRecord({ weight_kg: f(0.7) }, "HBNC").weight_kg.flags).toContain("out_of_range");
    expect(validateRecord({ weight_kg: f(6.1) }, "HBNC").weight_kg.status).toBe("needs_confirmation");
    expect(validateRecord({ weight_kg: f(2.3) }, "HBNC").weight_kg.status).toBe("ok");
  });
  it("temperature range", () => {
    expect(
      validateRecord({ temperature_c: f(33.9, 0.9, "33.9 degree") }, "HBNC").temperature_c.flags,
    ).toContain("out_of_range");
    expect(
      validateRecord({ temperature_c: f(42.1, 0.9, "42.1 degree") }, "HBNC").temperature_c.flags,
    ).toContain("out_of_range");
  });
  it("confidence 0.49 amber, 0.50 ok", () => {
    expect(validateRecord({ weight_kg: f(2.3, 0.49) }, "HBNC").weight_kg.status).toBe("needs_confirmation");
    expect(validateRecord({ weight_kg: f(2.3, 0.5) }, "HBNC").weight_kg.status).toBe("ok");
  });
  it("100 degree → maybe_fahrenheit with suggestion 37.8, value unchanged", () => {
    const r = validateRecord({ temperature_c: f(100, 0.9, "100 degree") }, "HBNC");
    expect(r.temperature_c.flags).toContain("maybe_fahrenheit");
    expect(r.temperature_c.suggestion).toBe(37.8);
    expect(r.temperature_c.value).toBe(100);
  });
  it("100 C is not fahrenheit", () => {
    const r = validateRecord({ temperature_c: f(100, 0.9, "100 c") }, "HBNC");
    expect(r.temperature_c.flags).not.toContain("maybe_fahrenheit");
  });
  it("diastolic >= systolic flagged", () => {
    const r = validateRecord({ bp_systolic: f(90), bp_diastolic: f(95) }, "ANC");
    expect(r.bp_systolic.flags).toContain("contradiction");
    expect(r.bp_diastolic.status).toBe("needs_confirmation");
  });
  it("gestation months 0 and 11 flagged", () => {
    expect(validateRecord({ gestation_months: f(0) }, "ANC").gestation_months.flags).toContain(
      "out_of_range",
    );
    expect(validateRecord({ gestation_months: f(11) }, "ANC").gestation_months.flags).toContain(
      "out_of_range",
    );
  });
  it("exclusive breastfeeding + not feeding contradiction", () => {
    const r = validateRecord({ breastfed_exclusively: f(true), feeding_status: f("not_feeding") }, "HBNC");
    expect(r.feeding_status.flags).toContain("contradiction");
  });
  it("required null → missing", () => {
    const r: RecordFields = validateRecord({ temperature_c: f(null, 0, null) }, "HBNC");
    expect(r.temperature_c.status).toBe("missing");
  });
});
