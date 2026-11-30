import { NextResponse } from "next/server";
import { z } from "zod";
import { getLlmConfig } from "@/lib/server/env";
import { apiError, logRequest, UpstreamError } from "@/lib/server/errors";
import { guard } from "@/lib/server/guard";
import { extractWithLlm } from "@/lib/server/providers/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ROUTE = "extract";

const Body = z.object({
  transcript: z.string().min(1).max(4000),
  visitType: z.enum(["HBNC", "ANC"]),
  fields: z
    .array(
      z.object({
        id: z.string().max(64),
        labelEn: z.string().max(120),
        type: z.enum(["number", "enum", "boolean", "string"]),
        unit: z.string().max(20).optional(),
        enum: z.array(z.string().max(40)).max(10).optional(),
      }),
    )
    .min(1)
    .max(40),
});

export async function POST(req: Request) {
  const t0 = Date.now();
  const limited = guard(ROUTE, req);
  if (limited) return limited;
  const cfg = getLlmConfig();
  if (!cfg) {
    logRequest(ROUTE, 503, t0);
    return apiError("key_not_set", 503);
  }
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return apiError("bad_request", 400);
  }
  try {
    const fields = await extractWithLlm(cfg, body.transcript, body.fields);
    logRequest(ROUTE, 200, t0, cfg.provider);
    return NextResponse.json({ fields, provider: cfg.provider === "sarvam" ? "sarvam-105b" : cfg.model });
  } catch (e) {
    const code = e instanceof UpstreamError ? e.code : "upstream_error";
    const status = code === "timeout" ? 504 : 502;
    logRequest(ROUTE, status, t0, cfg.provider);
    return apiError(
      code === "timeout" ? "timeout" : code === "invalid_output" ? "invalid_output" : "upstream_error",
      status,
    );
  }
}
