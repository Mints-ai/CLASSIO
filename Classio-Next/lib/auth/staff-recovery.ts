import "server-only";

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { sameOrigin } from "../session";
import { getAuthMode, getSupabasePublicConfig } from "../supabase/config";

const ROOT = "/staff/recovery";
const COOKIE = "classio-staff-recovery";
const MINUTE = 60_000;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type RecoveryState = { expires: number } & (
  { stage: "pending"; verifier: string; recipient: string } |
  { stage: "verified" | "signout"; school: string; uid: string; sid: string; access: string; refresh: string; uncertain?: true }
);
type Eligibility = { id: string; role: "teacher" | "school_admin"; school_id: string };

function configuration() {
  const { url, publishableKey } = getSupabasePublicConfig();
  const serviceKey = process.env.CLASSIO_STAFF_AUTH_SECRET;
  const key = process.env.CLASSIO_STAFF_INVITATION_KEY ?? "";
  const origin = new URL(process.env.CLASSIO_STAFF_APP_ORIGIN ?? "");
  const loopback = origin.hostname === "localhost" || origin.hostname === "127.0.0.1";
  if (!serviceKey || serviceKey === publishableKey || !/^[a-f0-9]{64}$/i.test(key) ||
      origin.href !== origin.origin + "/" || !(origin.protocol === "https:" || (loopback && origin.protocol === "http:"))) {
    throw new Error("Recovery configuration unavailable");
  }
  const secret = Buffer.from(key, "hex");
  return {
    url, publishableKey, serviceKey, origin,
    cookieKey: createHmac("sha256", secret).update("classio:staff-recovery:cookie:v1").digest(),
    recipientKey: (email: string) => createHmac("sha256", secret).update("classio:staff-recovery:recipient:v1:").update(email).digest("hex"),
  };
}
type Configuration = ReturnType<typeof configuration>;

function client(config: Configuration, privileged = false, deadline?: AbortSignal) {
  return createClient(config.url, privileged ? config.serviceKey : config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, {
      ...init, redirect: "error", cache: "no-store", signal: deadline ?? AbortSignal.timeout(8000),
    }) },
  });
}

function headers() {
  return { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
}

function result(status: string, code = 200) {
  return NextResponse.json({ status }, { status: code, headers: headers() });
}

function redirect(config: Configuration, path: string) {
  return NextResponse.redirect(new URL(path, config.origin), { status: 303, headers: headers() });
}

function setState(response: NextResponse, config: Configuration, state?: RecoveryState) {
  let cookie = "";
  if (state) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", config.cookieKey, nonce);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(state), "utf8"), cipher.final()]);
    cookie = Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString("base64url");
    if (cookie.length > 3800) throw new Error("Recovery session is too large");
  }
  response.cookies.set(COOKIE, cookie, {
    httpOnly: true, secure: config.origin.protocol === "https:", sameSite: "lax", path: ROOT,
    maxAge: state ? Math.max(0, Math.ceil((state.expires - Date.now()) / 1000)) : 0,
  });
  return response;
}

function readState(request: NextRequest, config: Configuration): RecoveryState | null {
  const cookie = request.cookies.get(COOKIE)?.value;
  if (!cookie || cookie.length > 3800) return null;
  try {
    const bytes = Buffer.from(cookie, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", config.cookieKey, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const value = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")) as RecoveryState;
    return value.expires > Date.now() ? value : null;
  } catch {
    return null;
  }
}

async function lookup(admin: SupabaseClient, email: string, id?: string): Promise<Eligibility | null> {
  const { data, error } = await admin.rpc("staff_recovery_eligibility", { p_email: email.toLowerCase(), p_user_id: id ?? null });
  if (error || !data || !UUID.test(data.id) || !UUID.test(data.school_id) ||
      (data.role !== "teacher" && data.role !== "school_admin")) return null;
  return data;
}

async function provider(config: Configuration, operation: string, body: unknown, deadline?: AbortSignal) {
  const url = new URL(`${config.url.replace(/\/+$/, "")}/auth/v1/${operation}`);
  if (operation === "recover") url.searchParams.set("redirect_to", new URL(`${ROOT}/callback`, config.origin).href);
  return fetch(url, {
    method: "POST", headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store", redirect: "error", signal: deadline ?? AbortSignal.timeout(8000),
  });
}

async function requestRecovery(request: NextRequest, config: Configuration, email: unknown) {
  const began = Date.now();
  const deadline = AbortSignal.timeout(2600);
  const response = result("requested", 202);
  const normalized = typeof email === "string" ? email.trim().toLowerCase() : "";
  // Preserve the verifier for an already requested link if a duplicate request
  // from this browser is throttled or the mail provider declines to send again.
  const existing = readState(request, config);
  const pending: RecoveryState = {
    stage: "pending", verifier: randomBytes(32).toString("base64url"),
    recipient: config.recipientKey(normalized), expires: began + 15 * MINUTE,
  };
  let sent = false;
  try {
    if (normalized.length <= 254 && EMAIL.test(normalized)) {
      const admin = client(config, true, deadline);
      const budget = await admin.rpc("staff_recovery_take_budget", { p_recipient_key: pending.recipient });
      if (!budget.error && budget.data === true && await lookup(admin, normalized)) {
        const delivery = await provider(config, "recover", {
          email: normalized, code_challenge: createHash("sha256").update(pending.verifier).digest("base64url"),
          code_challenge_method: "s256",
        }, deadline);
        sent = delivery.ok;
      }
    }
  } catch {
    // Keep account eligibility and mail errors out of the response and logs.
  }
  await new Promise(resolve => setTimeout(resolve, Math.max(0, 2800 - (Date.now() - began))));
  // A second request in the same browser uses a fresh verifier only if mail
  // was accepted. Return a ciphertext with the same shape for other outcomes.
  const state = !sent && existing?.stage === "pending" && existing.recipient === pending.recipient
    ? { ...pending, verifier: existing.verifier } : pending;
  return setState(response, config, state);
}

async function bindSession(config: Configuration, state: Extract<RecoveryState, { uid: string }>) {
  const auth = client(config).auth;
  const { data, error } = await auth.setSession({ access_token: state.access, refresh_token: state.refresh });
  if (error || !data.session || data.user?.id !== state.uid || !data.user.email) return null;
  const { data: claims, error: claimsError } = await auth.getClaims(data.session.access_token);
  if (claimsError || claims?.claims.sub !== state.uid || claims.claims.session_id !== state.sid) return null;
  return {
    auth, user: data.user, aal: claims.claims.aal,
    state: { ...state, access: data.session.access_token, refresh: data.session.refresh_token },
  };
}

function clearWorkspaceCookies(request: NextRequest, response: NextResponse, config: Configuration) {
  // Match only the established SDK storage family for the configured project.
  const key = `sb-${new URL(config.url).hostname.split(".")[0]}-auth-token`;
  for (const { name } of request.cookies.getAll()) {
    const suffix = name.slice(key.length);
    if (name === key || (name.startsWith(key) && /^\.\d+$/.test(suffix))) {
      response.cookies.set(name, "", { path: "/", maxAge: 0, secure: config.origin.protocol === "https:" });
    }
  }
  return response;
}

export async function handleRecoveryCallback(request: NextRequest) {
  try {
    if (getAuthMode() !== "supabase") return result("unavailable", 404);
    const config = configuration();
    const state = readState(request, config);
    const unavailable = () => redirect(config, `${ROOT}?invalid=1`);
    const code = request.nextUrl.searchParams.get("code");
    if (state?.stage !== "pending" || !code || !UUID.test(code)) return unavailable();

    const exchange = await provider(config, "token?grant_type=pkce", { auth_code: code, code_verifier: state.verifier });
    if (!exchange.ok) return unavailable();
    const session = await exchange.json();
    const auth = client(config).auth;
    const [{ data: verified }, { data: claims }] = await Promise.all([
      auth.getUser(session.access_token), auth.getClaims(session.access_token),
    ]);
    const user = verified.user;
    const sid = claims?.claims.session_id;
    if (!user?.email || config.recipientKey(user.email.toLowerCase()) !== state.recipient ||
        claims?.claims.sub !== user.id || typeof sid !== "string" || !UUID.test(sid) ||
        typeof session.refresh_token !== "string") return unavailable();
    const staff = await lookup(client(config, true), user.email, user.id);
    if (!staff) return unavailable();
    return setState(redirect(config, ROOT), config, {
      stage: "verified", expires: Date.now() + 10 * MINUTE, uid: user.id, sid, school: staff.school_id,
      access: session.access_token, refresh: session.refresh_token,
    });
  } catch {
    // The location is fixed and recovery details stay out of the response.
    return new NextResponse(null, { status: 303, headers: { ...headers(), Location: `${ROOT}?invalid=1` } });
  }
}

async function finishSignout(request: NextRequest, config: Configuration, bound: NonNullable<Awaited<ReturnType<typeof bindSession>>>) {
  const signedOut = await bound.auth.signOut({ scope: "global" }).then(value => !value.error, () => false);
  if (!signedOut) {
    return setState(result(bound.state.uncertain ? "signout_uncertain" : "signout", 503),
      config, { ...bound.state, stage: "signout" });
  }
  return clearWorkspaceCookies(request, setState(result(bound.state.uncertain ? "uncertain" : "complete"), config), config);
}

async function readAction(request: NextRequest): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const input: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return input && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function handleRecoveryAction(request: NextRequest) {
  try {
    if (getAuthMode() !== "supabase") return result("unavailable", 404);
    const config = configuration();
    if (request.headers.get("origin") !== config.origin.origin || !sameOrigin(request)) return result("invalid", 403);
    if (!request.headers.get("content-type")?.startsWith("application/json")) return result("invalid", 400);
    const body = await readAction(request);
    if (!body) return result("invalid", 400);
    if (body.action === "request") return await requestRecovery(request, config, body.email);
    const state = readState(request, config);
    if (!state || state.stage === "pending") return result("invalid", 401);
    const bound = await bindSession(config, state);
    if (!bound) return setState(result("invalid", 401), config);
    if (state.stage === "signout") return await finishSignout(request, config, bound);
    const admin = client(config, true);
    const staff = await lookup(admin, bound.user.email!, bound.user.id);
    if (!staff || staff.school_id !== state.school) return setState(result("invalid", 403), config);

    const hasVerifiedFactor = bound.user.factors?.some(factor => factor.status === "verified");
    const needsMfa = bound.aal !== "aal2" && (staff.role === "school_admin" || hasVerifiedFactor);
    if (body.action === "status") {
      return setState(result(needsMfa ? "mfa" : "password"), config, bound.state);
    }
    if (body.action === "mfa" && needsMfa && typeof body.code === "string" && /^\d{6}$/.test(body.code)) {
      const factors = await bound.auth.mfa.listFactors();
      const factor = factors.data?.totp.find(item => item.status === "verified");
      if (!factor) return result("invalid", 403);
      const verification = await bound.auth.mfa.challengeAndVerify({ factorId: factor.id, code: body.code });
      if (verification.error) return result("mfa_invalid", 400);
      const elevated = await bindSession(config, { ...bound.state,
        access: verification.data.access_token, refresh: verification.data.refresh_token,
      });
      if (!elevated || elevated.aal !== "aal2") return result("invalid", 403);
      return setState(result("password"), config, elevated.state);
    }
    if (body.action !== "reset") return result("invalid", 400);
    if (needsMfa) return result("mfa", 403);
    if (typeof body.password !== "string" || !body.password || body.password.length > 256 || body.password !== body.confirmation) {
      return result("mismatch", 400);
    }
    const claim = randomUUID();
    const args = { p_session_id: state.sid, p_user_id: state.uid, p_school_id: state.school, p_claim: claim };
    const reservation = await admin.rpc("staff_recovery_claim_reset", { ...args, p_release: false });
    if (reservation.error || reservation.data !== true) return result("unavailable", 409);
    const updated = await bound.auth.updateUser({ password: body.password }).catch(() => null);
    if (!updated) {
      bound.state.uncertain = true;
      return await finishSignout(request, config, bound);
    }
    if (updated.error) {
      if (["weak_password", "same_password", "validation_failed", "reauthentication_needed"].includes(updated.error.code ?? "")) {
        const released = await admin.rpc("staff_recovery_claim_reset", { ...args, p_release: true });
        if (released.error || released.data !== true) return result("unavailable", 503);
        return result(updated.error.code === "reauthentication_needed" ? "provider_policy" : "password_rejected", 400);
      }
      // A transport or unexpected provider failure can leave the password
      // write uncertain. Keep the reset claim and revoke sessions either way.
      bound.state.uncertain = true;
      return await finishSignout(request, config, bound);
    }
    return await finishSignout(request, config, bound);
  } catch {
    return result("unavailable", 503);
  }
}
