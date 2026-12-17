import { createHash, randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { authorizeAdminJsonPost, jsonNoStore, UUID_RE } from "../../../../../lib/academics/admin-route-guard";
import { invitationConfiguration } from "../../../../../lib/auth/staff-invitation-delivery";
import { familyOnboardingEnabled } from "../../../../../lib/supabase/config";

export async function POST(request: NextRequest) {
  const guard = await authorizeAdminJsonPost(request);
  if (!guard.ok) return guard.response;
  if (!familyOnboardingEnabled()) return jsonNoStore({ error: "Onboarding disabled." }, 403);

  const { staff, body, supabase } = guard;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.familyName === "string" ? body.familyName.trim() : "";
  const replace = body.linkId !== undefined;
  const id = replace ? body.linkId : body.enrollmentId;
  if (
    typeof id !== "string" ||
    !UUID_RE.test(id) ||
    (replace ? body.enrollmentId !== undefined : !name || name.length > 150) ||
    email.length > 254 ||
    !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)
  ) {
    return jsonNoStore({ error: "Check the invitation details." }, 400);
  }

  let issued = false;
  try {
    const pilot = await supabase.rpc("is_staff_only_pilot_mode");
    if (pilot.error || pilot.data !== false) return jsonNoStore({ error: "Onboarding unavailable." }, 403);
    const { admin, transport, from, origin } = invitationConfiguration();
    const code = randomBytes(32).toString("hex");
    const params = {
      p_school_id: staff.schoolId,
      p_email: email,
      p_token_hash: createHash("sha256").update(code).digest("hex"),
    };
    const result = replace
      ? await supabase.rpc("reissue_family_invitation", { ...params, p_link_id: id })
      : await supabase.rpc("issue_family_invitation", {
          ...params,
          p_enrollment_id: id,
          p_family_name: name,
        });
    if (result.error || !result.data) return jsonNoStore({ error: "Invitation declined." }, 409);
    issued = true;

    // Only provision after the caller's school-scoped RPC succeeds. Never change an existing account.
    const { error } = await admin.auth.admin.createUser({ email, email_confirm: false });
    if (error && error.code !== "email_exists" && error.code !== "user_already_exists") throw error;
    const sent = await transport.sendMail({
      from,
      to: { name: "", address: email },
      subject: "Activate your Classio family account",
      text: [
        "Your school invited you to Classio. This invitation expires in 48 hours.",
        "Open " + new URL("/family/invite", origin).href + " and verify this email address.",
        "Keep this one-time school code for activation after verification:",
        code,
        "Do not share this code. If you were not expecting this invitation, contact your school.",
      ].join("\n\n"),
    });
    if (!sent.accepted.length) throw Error();
    return jsonNoStore({ sent: true });
  } catch {
    return jsonNoStore({ issued, error: "Invitation delivery unconfirmed." }, 503);
  }
}
