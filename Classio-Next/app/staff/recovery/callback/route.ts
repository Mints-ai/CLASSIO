import type { NextRequest } from "next/server";
import { handleRecoveryCallback } from "../../../../lib/auth/staff-recovery";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return handleRecoveryCallback(request);
}
