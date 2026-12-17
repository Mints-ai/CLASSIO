import type { NextRequest } from "next/server";
import { authorizeAdminJsonPost, jsonNoStore, UUID_RE } from "../../../../../lib/academics/admin-route-guard";
import { deliverStaffInvitation } from "../../../../../lib/auth/staff-invitation-delivery";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const guard = await authorizeAdminJsonPost(request);
  if (!guard.ok) return guard.response;
  const { staffId, requestId } = guard.body;
  if (typeof staffId !== "string" || typeof requestId !== "string" ||
      !UUID_RE.test(staffId) || !UUID_RE.test(requestId)) {
    return jsonNoStore({ error: "Choose a staff member and try again." }, 400);
  }
  try {
    const status = await deliverStaffInvitation(guard.supabase, guard.staff.schoolId,
      staffId.toLowerCase(), requestId.toLowerCase());
    switch (status) {
      case "sent": return jsonNoStore({ status });
      case "sending": return jsonNoStore({ status, error: "Delivery is in progress. Check again shortly." }, 409);
      case "closed": return jsonNoStore({ status, error: "This invitation is closed. Issue another invitation if needed." }, 409);
      case "denied": return jsonNoStore({ error: "You cannot invite this staff member." }, 403);
      case "failed": return jsonNoStore({ error: "Invitation delivery could not be confirmed. Retry or contact support." }, 502);
      default: return jsonNoStore({ error: "Invitation service temporarily unavailable." }, 503);
    }
  } catch {
    return jsonNoStore({ error: "Invitation service temporarily unavailable." }, 503);
  }
}
