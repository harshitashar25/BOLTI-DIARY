// IDs from crypto.getRandomValues (works on plain-HTTP LAN origins, unlike randomUUID).
type RandomSource = { getRandomValues<T extends ArrayBufferView | null>(a: T): T };

function source(): RandomSource {
  const c = (globalThis as unknown as { crypto?: RandomSource }).crypto;
  if (!c || typeof c.getRandomValues !== "function") {
    throw new Error("crypto.getRandomValues unavailable");
  }
  return c;
}

export function uid(prefix = ""): string {
  const b = new Uint8Array(16);
  source().getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  return prefix ? `${prefix}_${id}` : id;
}
