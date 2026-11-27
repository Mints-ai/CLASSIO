import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const cookie = "classio_demo";

function sign(id: string) {
  const key = process.env.CLASSIO_SESSION_SECRET;
  if (!key || key.length < 32) throw new Error("CLASSIO_SESSION_SECRET must be at least 32 characters.");
  return createHmac("sha256", key).update(id).digest("hex");
}

export function readSession(request: NextRequest) {
  const value = request.cookies.get(cookie)?.value ?? "";
  const [id, signature, extra] = value.split(".");
  if (extra || !/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(signature ?? "")) return null;
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(id), "hex")) ? id : null;
}

export function initializeSession(request: NextRequest) {
  const existing = readSession(request);
  const id = existing ?? randomUUID();
  return { id, apply(response: NextResponse) {
    if (!existing) response.cookies.set(cookie, `${id}.${sign(id)}`, {
      httpOnly: true, sameSite: "strict", secure: request.nextUrl.protocol === "https:",
      path: "/", maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } };
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || request.headers.get("sec-fetch-site") === "cross-site") return false;
  return origin === (process.env.CLASSIO_ORIGIN ?? `${request.nextUrl.protocol}//${host}`);
}
