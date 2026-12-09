import type { NextRequest } from "next/server";
import { handleV1AttendanceGet, handleV1AttendancePost } from "../../../../lib/academics/v1-attendance-handler";

export async function GET(request: NextRequest) {
  return handleV1AttendanceGet(request);
}

export async function POST(request: NextRequest) {
  return handleV1AttendancePost(request);
}
