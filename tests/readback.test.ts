import { describe, it, expect } from "vitest";
import { buildReadback, READBACK_MAX } from "@/lib/core/readback";
import { validateRecord } from "@/lib/core/validate";
import { rec, derived } from "./helpers";

describe("readback", () => {
  const hb = () => {
    const f = rec(
      { weight_kg: 2.3, temperature_c: 37.5, feeding_status: "feeding_well", fast_breathing: false },
      2.4,
    );
    f.age_days = derived(7);
    return validateRecord(f, "HBNC");
  };
  it("HBNC template", () => {
    const t = buildReadback("सुनीता कुमारी", hb(), "HBNC");
    expect(t).toBe("सुनीता कुमारी, 7 दिन, वज़न 2.3 किलो, तापमान 37.5 डिग्री। यह सही है?");
    expect(t.length).toBeLessThanOrEqual(READBACK_MAX);
  });
  it("ANC template", () => {
    const f = validateRecord(
      rec(
        {
          gestation_months: 8,
          bp_systolic: 110,
          bp_diastolic: 80,
          severe_headache: false,
          blurred_vision: false,
          vaginal_bleeding: false,
          swelling_face_hands: false,
        },
        null,
      ),
      "ANC",
    );
    expect(buildReadback("मीना", f, "ANC")).toBe("मीना, 8 महीने, बीपी 110/80। यह सही है?");
  });
  it("suffix when danger unresolved; omits missing parts", () => {
    const f = rec({ weight_kg: 2.3, temperature_c: null }, 2.4);
    const t = buildReadback("सुनीता", validateRecord(f, "HBNC"), "HBNC", ["temperature_c"]);
    expect(t).toBe("सुनीता, वज़न 2.3 किलो। यह सही है? कुछ जाँच बाक़ी है।");
  });
  it("<= 120 chars with a long name, never 'सब ठीक'", () => {
    const t = buildReadback("अ".repeat(100), hb(), "HBNC", ["x"]);
    expect(t.length).toBeLessThanOrEqual(120);
    expect(t).not.toContain("सब ठीक");
  });
});
