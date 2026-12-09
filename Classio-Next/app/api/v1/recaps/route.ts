import type { NextRequest } from "next/server";
import { handleV1RecapsGet, handleV1RecapsPost } from "../../../../lib/academics/v1-recaps-handler";

export async function GET(request: NextRequest) {
  return handleV1RecapsGet(request);
}

export async function POST(request: NextRequest) {
  return handleV1RecapsPost(request);
}
