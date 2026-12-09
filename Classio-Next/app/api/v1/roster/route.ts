import type { NextRequest } from "next/server";
import { handleV1RosterGet, handleV1RosterPost } from "../../../../lib/academics/v1-roster-handler";

export async function GET(request: NextRequest) {
  return handleV1RosterGet(request);
}

export async function POST(request: NextRequest) {
  return handleV1RosterPost(request);
}
