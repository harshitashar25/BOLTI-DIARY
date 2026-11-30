import { describe, it, expect, vi, afterEach } from "vitest";
import { uid } from "@/lib/core/uid";

describe("uid", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("works without crypto.randomUUID", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    const a = uid();
    const b = uid("v");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(b.startsWith("v_")).toBe(true);
    expect(a).not.toBe(uid());
  });
});
