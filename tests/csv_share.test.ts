import { describe, it, expect } from "vitest";
import { toCsv, csvCell, HBNC_COLUMNS } from "@/lib/core/csv";
import { waAlertLink, telLink } from "@/lib/core/share";

describe("csv", () => {
  it("BOM, column order, escaping", () => {
    const s = toCsv([{ recordId: "r1", asha_remarks: 'a, "b"\nc', weight_kg: 2.3 }], HBNC_COLUMNS);
    expect(s.charCodeAt(0)).toBe(0xfeff);
    const [header] = s.slice(1).split("\r\n");
    expect(header.split(",")).toEqual(HBNC_COLUMNS);
    expect(s).toContain('"a, ""b""\nc"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(["x", "y"])).toBe("x; y");
  });
});

describe("share", () => {
  it("wa.me link strips non-digits and encodes text", () => {
    const l = waAlertLink("+91 90000-00000", {
      name: "सुनीता कुमारी",
      ward: 3,
      ageDays: 7,
      reasons: ["तापमान"],
    });
    expect(l.startsWith("https://wa.me/919000000000?text=")).toBe(true);
    const text = decodeURIComponent(l.split("text=")[1]);
    expect(text).toBe("ख़तरा: सुनीता कुमारी (वार्ड 3), 7 दिन। तापमान। कृपया देखें। (Bolti Diary demo)");
    expect(l).not.toContain(" ");
  });
  it("tel link", () => expect(telLink("90000 00000")).toBe("tel:9000000000"));
});
