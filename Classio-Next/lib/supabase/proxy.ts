import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "../types/database";
import { getAuthMode, getSupabasePublicConfig, enabledFamilyModules, familyOnboardingEnabled } from "./config";

const PROTECTED_PREFIXES = ["/management", "/teacher", "/student", "/mfa"];

function isProtectedPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    PROTECTED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  );
}

function applyNoStoreHeaders(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  response.headers.set("Pragma", "no-cache");
  return response;
}

function redirectWithCookies(
  url: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return applyNoStoreHeaders(redirectResponse);
}

function serviceUnavailableResponse(request: NextRequest): NextResponse {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return applyNoStoreHeaders(
      NextResponse.json({ error: "Authentication service is temporarily unavailable." }, { status: 503 })
    );
  }
  return applyNoStoreHeaders(
    new NextResponse("Authentication service is temporarily unavailable.", { status: 503 })
  );
}

export type ProxySupabaseFactory = typeof createServerClient<Database>;

export async function updateSupabaseSession(
  request: NextRequest,
  createClient: ProxySupabaseFactory = createServerClient<Database>
): Promise<NextResponse> {
  let mode: "demo" | "supabase";
  try {
    mode = getAuthMode();
  } catch {
    return serviceUnavailableResponse(request);
  }

  // Block all demo persistence endpoints whenever demo mode is not explicitly enabled.
  if (mode !== "demo" && request.nextUrl.pathname.startsWith("/api/demo")) {
    return applyNoStoreHeaders(
      NextResponse.json({ error: "Demo endpoints are disabled in Supabase mode." }, { status: 403 })
    );
  }

  if (mode === "demo" || request.nextUrl.pathname === "/staff/recovery" ||
      request.nextUrl.pathname.startsWith("/staff/recovery/")) {
    return NextResponse.next({ request });
  }

  let url: string;
  let publishableKey: string;
  try {
    ({ url, publishableKey } = getSupabasePublicConfig());
  } catch {
    return serviceUnavailableResponse(request);
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Verify JWT claims and refresh session cookies if needed.
  const { data, error } = await supabase.auth.getClaims();
  const hasUser = !error && Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;
  const familyPortal = pathname === "/student" && enabledFamilyModules().length > 0;

  if (
    (pathname === "/student" && !familyPortal) ||
    pathname.startsWith("/student/") ||
    (pathname === "/family/invite" && !familyOnboardingEnabled()) ||
    pathname.startsWith("/family/invite/")
  ) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "?error=family_unavailable";
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  if (!hasUser && isProtectedPath(pathname) && !familyPortal) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  return applyNoStoreHeaders(supabaseResponse);
}
