import { NextResponse } from "next/server";
import { keyStatus } from "@/lib/server/env";
import pkg from "../../../../package.json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: true, version: pkg.version, keys: keyStatus() });
}
