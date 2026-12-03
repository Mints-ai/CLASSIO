import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "../supabase/server";
import { getAuthMode } from "../supabase/config";
import { sameOrigin } from "../session";

export type LogoutClient = {
  auth: {
    signOut: () => Promise<{ error: unknown | null }>;
  };
};

export async function handleLogoutPost(
  request: NextRequest,
  createClient: () => Promise<LogoutClient> = createSupabaseServerClient
) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Origin denied" }, { status: 403 });
  }

  let mode: "demo" | "supabase";
  try {
    mode = getAuthMode();
  } catch {
    return NextResponse.json({ error: "Authentication mode is not configured." }, { status: 503 });
  }

  if (mode === "supabase") {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        const errRes = NextResponse.json({ error: "Unable to complete sign out." }, { status: 503 });
        errRes.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
        return errRes;
      }
    } catch {
      const errRes = NextResponse.json({ error: "Unable to complete sign out." }, { status: 503 });
      errRes.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
      return errRes;
    }
  }

  const response = NextResponse.json({ ok: true });
  response.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  return response;
}
