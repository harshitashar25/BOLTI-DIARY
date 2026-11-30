// In-memory sliding-window rate limit: 40/min per IP, 120/min global, per route.
const WINDOW_MS = 60_000;
const PER_IP = 40;
const GLOBAL = 120;

const buckets = new Map<string, number[]>();

function prune(arr: number[], now: number) {
  while (arr.length && now - arr[0] >= WINDOW_MS) arr.shift();
}

export function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local";
}

/** Returns null when allowed, or seconds to wait. */
export function rateLimit(route: string, ip: string, now = Date.now()): number | null {
  const gk = `${route}|*`;
  const ik = `${route}|${ip}`;
  const g = buckets.get(gk) ?? [];
  const i = buckets.get(ik) ?? [];
  prune(g, now);
  prune(i, now);
  buckets.set(gk, g);
  buckets.set(ik, i);
  if (i.length >= PER_IP) return Math.max(1, Math.ceil((WINDOW_MS - (now - i[0])) / 1000));
  if (g.length >= GLOBAL) return Math.max(1, Math.ceil((WINDOW_MS - (now - g[0])) / 1000));
  g.push(now);
  i.push(now);
  return null;
}

export function _resetRateLimit() {
  buckets.clear();
}
