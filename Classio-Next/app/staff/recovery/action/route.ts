import type { NextRequest } from "next/server";
import { handleRecoveryAction } from "../../../../lib/auth/staff-recovery";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return handleRecoveryAction(request);
}
