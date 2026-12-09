import type { NextRequest } from "next/server";
import { handleAdminStaffPost } from "../../../../lib/academics/admin-staff-handler";

export async function POST(request: NextRequest) {
  return handleAdminStaffPost(request);
}
