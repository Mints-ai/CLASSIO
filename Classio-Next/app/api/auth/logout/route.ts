import type { NextRequest } from "next/server";
import { handleLogoutPost } from "../../../../lib/auth/logout-handler";

export async function POST(request: NextRequest) {
  return handleLogoutPost(request);
}
