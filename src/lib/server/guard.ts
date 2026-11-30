import { apiError } from "./errors";
import { clientIp, rateLimit } from "./ratelimit";

export function guard(route: string, req: Request) {
  const wait = rateLimit(route, clientIp(req));
  if (wait !== null) return apiError("rate_limited", 429, { "Retry-After": String(wait) });
  return null;
}
