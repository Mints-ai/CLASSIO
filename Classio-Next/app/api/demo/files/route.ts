import type { NextRequest } from "next/server";
import { db } from "../../../../lib/db";
import { readSession, sameOrigin } from "../../../../lib/session";
import { json } from "../../../../lib/http";

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return json({ error: "Origin denied" }, 403);
  try {
    const demo = readSession(request);
    if (!demo) return json({ error: "Start a demo session first" }, 401);
    await db().query("DELETE FROM classio_demo_files WHERE demo_id = $1", [demo]);
    return new Response(null, { status: 204 });
  } catch { return json({ error: "File store unavailable" }, 503); }
}
