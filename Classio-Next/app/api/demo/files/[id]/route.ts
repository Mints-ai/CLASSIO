import type { NextRequest } from "next/server";
import { db } from "../../../../../lib/db";
import { readSession, sameOrigin } from "../../../../../lib/session";
import { BodyTooLarge, json, limitedBody } from "../../../../../lib/http";
import { isExplicitDemoMode } from "../../../../../lib/supabase/config";

type Context = { params: Promise<{id: string}> };
const validId = /^[a-z0-9-]{1,100}$/i;
export async function GET(request: NextRequest, context: Context) {
  if (!isExplicitDemoMode()) return json({ error: "Demo endpoints are disabled" }, 403);
  try {
    const demo = readSession(request);
    const {id} = await context.params;
    if (!demo || !validId.test(id)) return json({ error: "File unavailable" }, 404);
    const result = await db().query<{content: Buffer, mime_type: string}>(
      "SELECT content, mime_type FROM classio_demo_files WHERE demo_id = $1 AND file_id = $2", [demo, id],
    );
    const file = result.rows[0];
    if (!file) return json({ error: "File unavailable" }, 404);
    return new Response(new Uint8Array(file.content), { headers: {
      "Content-Type": "application/octet-stream", "X-Classio-File-Type": file.mime_type,
      "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "Content-Disposition": "attachment",
    } });
  } catch { return json({ error: "File store unavailable" }, 503); }
}

export async function PUT(request: NextRequest, context: Context) {
  if (!isExplicitDemoMode()) return json({ error: "Demo endpoints are disabled" }, 403);
  if (!sameOrigin(request)) return json({ error: "Origin denied" }, 403);
  try {
    const demo = readSession(request);
    const {id} = await context.params;
    if (!demo || !validId.test(id)) return json({ error: "Invalid file request" }, 400);
    const mime = request.headers.get("content-type") ?? "application/octet-stream";
    if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(mime)) return json({ error: "Invalid file type" }, 400);
    const bytes = await limitedBody(request, 20 * 1024 * 1024);
    if (!bytes.length) return json({ error: "Choose a file" }, 400);
    await db().query(
      "INSERT INTO classio_demo_files (demo_id, file_id, mime_type, content) VALUES ($1, $2, $3, $4) ON CONFLICT (demo_id, file_id) DO UPDATE SET mime_type = EXCLUDED.mime_type, content = EXCLUDED.content, updated_at = now()",
      [demo, id, mime, bytes],
    );
    return new Response(null, { status: 204 });
  } catch (error) {
    return error instanceof BodyTooLarge ? json({ error: "File is too large" }, 413) : json({ error: "File store unavailable" }, 503);
  }
}
