import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "../../../lib/supabase/server";
import { getAuthMode } from "../../../lib/supabase/config";
import { sanitizeInternalRedirect } from "../../../lib/auth/redirect";

export async function GET(request: NextRequest) {
  let mode: "demo" | "supabase";
  try {
    mode = getAuthMode();
  } catch {
    return NextResponse.json({ error: "Authentication mode is not configured." }, { status: 503 });
  }

  if (mode !== "supabase") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = sanitizeInternalRedirect(requestUrl.searchParams.get("next"), "/");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", request.url));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/login?error=auth_callback_failed", request.url));
  }

  const response = NextResponse.redirect(new URL(next, request.url));
  response.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  return response;
}
