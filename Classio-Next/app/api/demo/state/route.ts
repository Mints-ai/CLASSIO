import type { NextRequest } from "next/server";
import { db } from "../../../../lib/db";
import { initializeSession, readSession, sameOrigin } from "../../../../lib/session";
import { BodyTooLarge, json, limitedBody } from "../../../../lib/http";
import { isExplicitDemoMode } from "../../../../lib/supabase/config";

export async function GET(request: NextRequest) {
  if (!isExplicitDemoMode()) return json({ error: "Demo endpoints are disabled" }, 403);
  try {
    const session = initializeSession(request);
    const result = await db().query(
      "SELECT snapshot, revision FROM classio_demo_sessions WHERE id = $1", [session.id],
    );
    return session.apply(json(result.rows[0] ?? { snapshot: null, revision: 0 }));
  } catch {
    return json({ error: "Database unavailable" }, 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!isExplicitDemoMode()) return json({ error: "Demo endpoints are disabled" }, 403);
  if (!sameOrigin(request)) return json({ error: "Origin denied" }, 403);
  try {
    const id = readSession(request);
    if (!id) return json({ error: "Start a demo session first" }, 401);

    const encoded = await limitedBody(request, 2_000_000);
    const payload = JSON.parse(encoded.toString("utf8"));
    const revision = payload?.revision;
    const snapshot = payload?.snapshot;
    if (!Number.isSafeInteger(revision) || revision < 0 || revision >= 2147483647 ||
        !snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
      return json({ error: "Invalid demo state" }, 400);
    }
    const data = JSON.stringify(snapshot);
    const result = revision === 0
      ? await db().query(
          "INSERT INTO classio_demo_sessions (id, snapshot) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO NOTHING RETURNING revision", [id, data],
        )
      : await db().query(
          "UPDATE classio_demo_sessions SET snapshot = $2::jsonb, revision = revision + 1, updated_at = now() WHERE id = $1 AND revision = $3 RETURNING revision",
          [id, data, revision],
        );
    if (!result.rowCount) return json({ error: "Another tab saved changes. Reload before editing again." }, 409);
    return json({ revision: result.rows[0].revision });
  } catch (error) {
    if (error instanceof BodyTooLarge) return json({ error: "Demo state is too large" }, 413);
    if (error instanceof SyntaxError) return json({ error: "Invalid JSON" }, 400);
    return json({ error: "Database unavailable" }, 503);
  }
}
