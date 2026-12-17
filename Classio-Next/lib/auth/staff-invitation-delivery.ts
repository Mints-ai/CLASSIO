import "server-only";

import { createHash, createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import type { AdminRpcClient } from "../academics/admin-route-guard";
import { getSupabasePublicConfig } from "../supabase/config";

type DeliveryContext = {
  email: string;
  user_id: string | null;
  managed: boolean | null;
  other_staff: boolean | null;
  confirmed: boolean;
  password_set: boolean;
  conflict: boolean;
  birth_marker: string;
};

export function invitationConfiguration() {
  const key = process.env.CLASSIO_STAFF_AUTH_SECRET;
  const signingKey = process.env.CLASSIO_STAFF_INVITATION_KEY;
  const smtp = new URL(process.env.CLASSIO_STAFF_SMTP_URL ?? "");
  const origin = new URL(process.env.CLASSIO_STAFF_APP_ORIGIN ?? "");
  const from = process.env.CLASSIO_STAFF_MAIL_FROM;
  const loopback = (host: string) => host === "localhost" || host === "127.0.0.1";
  if (!key || !signingKey || !/^[0-9a-f]{64}$/i.test(signingKey) || !from ||
      origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash ||
      (origin.protocol !== "https:" && !(origin.protocol === "http:" && loopback(origin.hostname))) ||
      !["smtp:", "smtps:"].includes(smtp.protocol)) {
    throw new Error("Invitation service unavailable");
  }
  const { url, publishableKey } = getSupabasePublicConfig();
  if (key === publishableKey) throw new Error("Invitation service unavailable");
  const admin = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(12000) }) },
  });
  const transport = nodemailer.createTransport({
    host: smtp.hostname,
    port: Number(smtp.port || (smtp.protocol === "smtps:" ? 465 : 587)),
    secure: smtp.protocol === "smtps:",
    requireTLS: smtp.protocol === "smtp:" && !loopback(smtp.hostname),
    auth: smtp.username ? { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) } : undefined,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return { admin, signingKey, transport, origin, from };
}

export async function deliverStaffInvitation(
  session: AdminRpcClient, schoolId: string, staffId: string, requestId: string
): Promise<"sent" | "sending" | "closed" | "denied" | "failed" | "unavailable"> {
  let config: ReturnType<typeof invitationConfiguration>;
  try {
    config = invitationConfiguration();
  } catch {
    return "unavailable";
  }
  const { admin, signingKey, transport, origin, from } = config;
  const ticket = createHmac("sha256", Buffer.from(signingKey, "hex"))
    .update(`classio-staff-invite:${schoolId}:${staffId}:${requestId}`).digest("hex");
  const hash = createHash("sha256").update(ticket).digest("hex");
  const { data, error } = await session.rpc("admin_begin_staff_invitation_delivery", {
    p_school_id: schoolId, p_staff_id: staffId, p_request_id: requestId, p_token_hash: hash,
  });
  if (error) return error.code === "42501" ? "denied" : "unavailable";
  const attempt = data as { state?: string; claim?: string } | null;
  if (attempt?.state === "sent" || attempt?.state === "sending" || attempt?.state === "closed") return attempt.state;
  if (attempt?.state !== "claimed" || !attempt.claim) return "unavailable";

  const getContext = async (): Promise<DeliveryContext> => {
    const result = await admin.rpc("staff_invitation_delivery_context", { p_claim: attempt.claim });
    if (result.error || !result.data || result.data.conflict || result.data.other_staff) {
      throw new Error("Invitation unavailable");
    }
    return result.data;
  };
  let sent = false;
  try {
    let context = await getContext();
    const activation = new URL("/staff/invite", origin);
    const fragment = new URLSearchParams({ ticket });
    if (!context.user_id || (context.managed && (!context.confirmed || !context.password_set))) {
      const type = context.confirmed ? "magiclink" : "invite";
      const { data: link, error: linkError } = await admin.auth.admin.generateLink({
        type, email: context.email, options: { data: { classio_staff_birth: context.birth_marker } },
      });
      const linked = await getContext();
      if (linkError || !linked.managed || link.user?.id !== linked.user_id ||
          (context.user_id && context.user_id !== linked.user_id) || !link.properties?.hashed_token) {
        throw new Error("Email verification unavailable");
      }
      context = linked;
      fragment.set("proof", link.properties.hashed_token);
      fragment.set("type", type);
    }
    activation.hash = fragment.toString();

    const current = await getContext();
    if (current.user_id !== context.user_id || current.email !== context.email) throw new Error("Invitation changed");
    const delivery = await transport.sendMail({
      from, to: context.email, subject: "Your CLASSIO staff invitation",
      messageId: `<staff-invitation-${requestId}@classio.invalid>`,
      text: "Your school has invited you to CLASSIO. Open this page and follow the confirmation instructions. " +
        "If you already have a CLASSIO staff account, use your existing password.\n\n" + activation.href + "\n",
    });
    sent = delivery.accepted.length === 1 && delivery.rejected.length === 0;
  } catch {
    // Provider and SMTP errors can contain recipients and credential-bearing URLs.
  }
  const finished = await admin.rpc("finish_staff_invitation_delivery", { p_claim: attempt.claim, p_sent: sent });
  return finished.error || finished.data !== true ? "unavailable" : sent ? "sent" : "failed";
}
