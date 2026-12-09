import type { NextRequest } from "next/server";
import { handleAdminEnrollmentPost } from "../../../../lib/academics/admin-enrollment-handler";

export async function POST(request: NextRequest) {
  return handleAdminEnrollmentPost(request);
}
