import { describe, it, expect } from "vitest";
import { ageDays, visitNumber, nextHbncDue, weeksRange, trimester, deriveFields } from "@/lib/core/derive";
import { ASHA, buildSeed } from "@/lib/core/seedData";

describe("derive", () => {
  it("age across a month boundary", () => {
    expect(ageDays("2026-10-28", "2026-11-04")).toBe(7);
    expect(ageDays("2026-12-30", "2027-01-02")).toBe(3);
  });
  it("visit number at schedule days and between", () => {
    for (const d of [3, 7, 14, 21, 28, 42]) expect(visitNumber(d)).toEqual({ day: d, offSchedule: false });
    expect(visitNumber(8)).toEqual({ day: 7, offSchedule: false });
    expect(visitNumber(10).day).toBe(7);
    expect(visitNumber(10).offSchedule).toBe(true);
    expect(visitNumber(35)).toEqual({ day: 28, offSchedule: true });
    expect(visitNumber(1).day).toBe(3);
  });
  it("next due date", () => {
    expect(nextHbncDue("2026-11-23", 7)).toBe("2026-12-07");
    expect(nextHbncDue("2026-01-01", 42)).toBeNull();
  });
  it("weeks range and trimester from months", () => {
    expect(weeksRange(8)).toEqual([32, 35]);
    expect(trimester(2)).toBe(1);
    expect(trimester(5)).toBe(2);
    expect(trimester(8)).toBe(3);
  });
  it("birth_weight_kg derived and ok", () => {
    const today = "2026-11-30";
    const seed = buildSeed(today);
    const nb = seed.beneficiaries.find((b) => b.id === "nb-0102")!;
    const d = deriveFields({
      type: "HBNC",
      recordId: "r1",
      beneficiary: nb,
      asha: ASHA,
      visitDate: today,
      visitTime: "10:00",
      sttProvider: "demo",
    });
    expect(d.birth_weight_kg).toMatchObject({ value: 2.4, source: "derived", status: "ok" });
    expect(d.age_days.value).toBe(7);
    expect(d.visit_number.value).toBe(7);
    expect(d.next_due_date.value).toBe("2026-12-07");
  });
});
