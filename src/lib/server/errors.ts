import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "key_not_set"
  | "timeout"
  | "upstream_error"
  | "bad_audio"
  | "bad_request"
  | "too_long"
  | "rate_limited"
  | "invalid_output";

const MESSAGES: Record<ApiErrorCode, string> = {
  key_not_set: "Key not set – Demo Mode chalaiye",
  timeout: "Upstream timed out",
  upstream_error: "Upstream provider failed",
  bad_audio: "Audio missing, too large or too long",
  bad_request: "Bad request",
  too_long: "Text too long",
  rate_limited: "Too many requests",
  invalid_output: "Model returned invalid output",
};

export function apiError(code: ApiErrorCode, status: number, headers?: Record<string, string>) {
  return NextResponse.json({ error: code, message: MESSAGES[code] }, { status, headers });
}

export class UpstreamError extends Error {
  constructor(public code: "timeout" | "upstream_error" | "invalid_output") {
    super(code);
  }
}

/** Logs only route/status/latency/provider. Never audio or text. */
export function logRequest(route: string, status: number, startedAt: number, provider?: string) {
  const line = { route, status, latencyMs: Date.now() - startedAt, provider: provider ?? null };
  console.log(JSON.stringify(line));
}
