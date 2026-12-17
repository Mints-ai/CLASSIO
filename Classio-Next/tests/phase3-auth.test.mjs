import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import {
  AuthConfigurationError,
  enabledFamilyModules,
  getAuthMode,
  getSupabasePublicConfig,
  isExplicitDemoMode,
} from "../lib/supabase/config.ts";
import { sanitizeInternalRedirect } from "../lib/auth/redirect.ts";
import { resolveAuthenticatedStaff } from "../lib/auth/server-auth.ts";
import { updateSupabaseSession } from "../lib/supabase/proxy.ts";
import { handleLogoutPost } from "../lib/auth/logout-handler.ts";
import * as logoutRoute from "../app/api/auth/logout/route.ts";
import {
  classifyMfaVerifyError,
  isValidTotpCode,
  selectMfaAction,
} from "../lib/auth/mfa-helpers.ts";

function createMockSupabaseClient({
  userResult = { data: { user: { id: "u1", email: "staff@school.edu" } }, error: null },
  profileResult = {
    data: {
      id: "u1",
      school_id: "s1",
      role: "teacher",
      full_name: "Test Staff",
      email: "staff@school.edu",
      status: "active",
    },
    error: null,
  },
  staffResult = {
    data: {
      id: "st1",
      school_id: "s1",
      user_id: "u1",
      staff_role: "teacher",
      full_name: "Test Staff",
      title: "Teacher",
      is_active: true,
    },
    error: null,
  },
  schoolResult = {
    data: { id: "s1", name: "Sunrise Public School", code: "SUNRISE-01", status: "active" },
    error: null,
  },
  aalResult = { data: { currentLevel: "aal1" }, error: null },
  rpcResult = { data: true, error: null },
} = {}) {
  let rpcCalled = false;
  return {
    wasRpcCalled: () => rpcCalled,
    auth: {
      getUser: async () => userResult,
      mfa: {
        getAuthenticatorAssuranceLevel: async () => aalResult,
      },
    },
    from: (table) => ({
      select: () => {
        const chain = {
          eq: () => chain,
          maybeSingle: async () => {
            if (table === "user_profiles") return profileResult;
            if (table === "school_staff") return staffResult;
            if (table === "schools") return schoolResult;
            return { data: null, error: null };
          },
        };
        return chain;
      },
    }),
    rpc: async () => {
      rpcCalled = true;
      return rpcResult;
    },
  };
}

describe("Phase 3 Auth Configuration (Fail-Closed)", () => {
  const originalMode = process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });

  afterEach(() => {
    if (originalMode !== undefined) process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = originalMode;
    else delete process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
    if (originalUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    else delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (originalKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
    else delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });

  it("throws AuthConfigurationError when NEXT_PUBLIC_CLASSIO_AUTH_MODE is missing or invalid", () => {
    assert.throws(() => getAuthMode(), AuthConfigurationError);
    assert.equal(isExplicitDemoMode(), false);

    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "invalid";
    assert.throws(() => getAuthMode(), AuthConfigurationError);
    assert.equal(isExplicitDemoMode(), false);
  });

  it("accepts explicit demo and supabase modes", () => {
    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "demo";
    assert.equal(getAuthMode(), "demo");
    assert.equal(isExplicitDemoMode(), true);

    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "supabase";
    assert.equal(getAuthMode(), "supabase");
    assert.equal(isExplicitDemoMode(), false);
  });

  it("fails closed when Supabase URL or publishable key is missing or malformed", () => {
    assert.throws(() => getSupabasePublicConfig(), AuthConfigurationError);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-url";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    assert.throws(() => getSupabasePublicConfig(), AuthConfigurationError);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    assert.deepEqual(getSupabasePublicConfig(), {
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_test",
    });
  });
});

describe("Phase 3 Open Redirect Protection", () => {
  it("allows internal allowlisted routes and rejects external/protocol-relative URLs", () => {
    assert.equal(sanitizeInternalRedirect("/management"), "/management");
    assert.equal(sanitizeInternalRedirect("/teacher?tab=today"), "/teacher?tab=today");
    assert.equal(sanitizeInternalRedirect("/staff/invite?token=abc"), "/staff/invite?token=abc");
    assert.equal(sanitizeInternalRedirect("/mfa"), "/mfa");
    assert.equal(sanitizeInternalRedirect("/student"), "/");
    assert.equal(sanitizeInternalRedirect("/family/invite"), "/");
    assert.equal(sanitizeInternalRedirect("//evil.com"), "/");
    assert.equal(sanitizeInternalRedirect("https://evil.com/phish"), "/");
    assert.equal(sanitizeInternalRedirect("/\\evil.com"), "/");
    assert.equal(sanitizeInternalRedirect("/unknown-route"), "/");
    assert.equal(sanitizeInternalRedirect(undefined, "/login"), "/login");
  });
});

describe("Phase 3 Server Authorization (resolveAuthenticatedStaff)", () => {
  const originalMode = process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "supabase";
  });

  afterEach(() => {
    if (originalMode !== undefined) process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = originalMode;
    else delete process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
  });

  it("authorizes active teacher", async () => {
    const client = createMockSupabaseClient();
    const res = await resolveAuthenticatedStaff(client);
    assert.equal(res.status, "authorized");
    assert.equal(res.staff.role, "teacher");
  });

  it("requires MFA for AAL1 school_admin without calling is_school_admin RPC", async () => {
    const client = createMockSupabaseClient({
      profileResult: {
        data: { id: "u1", school_id: "s1", role: "school_admin", full_name: "Admin", email: "a@s.edu", status: "active" },
        error: null,
      },
      staffResult: {
        data: { id: "st1", school_id: "s1", user_id: "u1", staff_role: "school_admin", full_name: "Admin", title: "Principal", is_active: true },
        error: null,
      },
      aalResult: { data: { currentLevel: "aal1" }, error: null },
    });
    const res = await resolveAuthenticatedStaff(client);
    assert.equal(res.status, "mfa_required");
    assert.equal(client.wasRpcCalled(), false);
  });

  it("authorizes AAL2 school_admin when is_school_admin RPC returns true", async () => {
    const client = createMockSupabaseClient({
      profileResult: {
        data: { id: "u1", school_id: "s1", role: "school_admin", full_name: "Admin", email: "a@s.edu", status: "active" },
        error: null,
      },
      staffResult: {
        data: { id: "st1", school_id: "s1", user_id: "u1", staff_role: "school_admin", full_name: "Admin", title: "Principal", is_active: true },
        error: null,
      },
      aalResult: { data: { currentLevel: "aal2" }, error: null },
      rpcResult: { data: true, error: null },
    });
    const res = await resolveAuthenticatedStaff(client);
    assert.equal(res.status, "authorized");
    assert.equal(res.staff.role, "school_admin");
    assert.equal(res.staff.aal, "aal2");
    assert.equal(client.wasRpcCalled(), true);
  });

  it("denies AAL2 school_admin when is_school_admin RPC returns false", async () => {
    const client = createMockSupabaseClient({
      profileResult: {
        data: { id: "u1", school_id: "s1", role: "school_admin", full_name: "Admin", email: "a@s.edu", status: "active" },
        error: null,
      },
      staffResult: {
        data: { id: "st1", school_id: "s1", user_id: "u1", staff_role: "school_admin", full_name: "Admin", title: "Principal", is_active: true },
        error: null,
      },
      aalResult: { data: { currentLevel: "aal2" }, error: null },
      rpcResult: { data: false, error: null },
    });
    const res = await resolveAuthenticatedStaff(client);
    assert.deepEqual(res, { status: "denied", reason: "mfa_db_check_failed" });
  });

  it("denies family role, missing profile, disabled staff, suspended school, and role mismatch", async () => {
    const familyRes = await resolveAuthenticatedStaff(
      createMockSupabaseClient({
        profileResult: { data: { id: "u1", school_id: "s1", role: "family", full_name: "F", email: "f@e.com", status: "active" }, error: null },
      })
    );
    assert.deepEqual(familyRes, { status: "denied", reason: "family_unavailable" });

    const missingProfileRes = await resolveAuthenticatedStaff(
      createMockSupabaseClient({ profileResult: { data: null, error: null } })
    );
    assert.deepEqual(missingProfileRes, { status: "denied", reason: "inactive_or_missing_staff" });

    const disabledStaffRes = await resolveAuthenticatedStaff(
      createMockSupabaseClient({
        staffResult: { data: { id: "st1", school_id: "s1", user_id: "u1", staff_role: "teacher", full_name: "T", title: "", is_active: false }, error: null },
      })
    );
    assert.deepEqual(disabledStaffRes, { status: "denied", reason: "inactive_or_missing_staff" });

    const suspendedSchoolRes = await resolveAuthenticatedStaff(
      createMockSupabaseClient({
        schoolResult: { data: { id: "s1", name: "S", code: "S1", status: "suspended" }, error: null },
      })
    );
    assert.deepEqual(suspendedSchoolRes, { status: "denied", reason: "suspended_school" });

    const mismatchRes = await resolveAuthenticatedStaff(
      createMockSupabaseClient({
        staffResult: { data: { id: "st1", school_id: "s1", user_id: "u1", staff_role: "school_admin", full_name: "T", title: "", is_active: true }, error: null },
      })
    );
    assert.deepEqual(mismatchRes, { status: "denied", reason: "inactive_or_missing_staff" });
  });

  it("returns unauthenticated for invalid/expired session", async () => {
    const res = await resolveAuthenticatedStaff(
      createMockSupabaseClient({
        userResult: { data: { user: null }, error: { name: "AuthSessionMissingError", status: 401, message: "JWT expired" } },
      })
    );
    assert.deepEqual(res, { status: "unauthenticated" });
  });

  it("returns service_unavailable on temporary DB or auth service failures without denying/logging out", async () => {
    const dbErrRes = await resolveAuthenticatedStaff(
      createMockSupabaseClient({
        profileResult: { data: null, error: { message: "connection timeout" } },
      })
    );
    assert.deepEqual(dbErrRes, { status: "service_unavailable" });

    const authErrRes = await resolveAuthenticatedStaff(
      createMockSupabaseClient({
        userResult: { data: { user: null }, error: { name: "AuthRetryableFetchError", status: 503, message: "fetch failed" } },
      })
    );
    assert.deepEqual(authErrRes, { status: "service_unavailable" });
  });
});

describe("Phase 3 Proxy & Route Isolation (updateSupabaseSession)", () => {
  const originalMode = process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  afterEach(() => {
    if (originalMode !== undefined) process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = originalMode;
    else delete process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
    if (originalUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    else delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (originalKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
    else delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });

  it("passes through in explicit demo mode and fails closed on invalid mode or missing Supabase config", async () => {
    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "demo";
    const demoRes = await updateSupabaseSession(new NextRequest("http://localhost:3000/management"));
    assert.equal(demoRes.status, 200);

    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "broken";
    const badModeRes = await updateSupabaseSession(new NextRequest("http://localhost:3000/management"));
    assert.equal(badModeRes.status, 503);

    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "supabase";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const missingCfgRes = await updateSupabaseSession(new NextRequest("http://localhost:3000/management"));
    assert.equal(missingCfgRes.status, 503);
    assert.match(missingCfgRes.headers.get("cache-control") ?? "", /no-store/);
  });

  it("keeps the recovery callback outside workspace session handling and protects neighboring routes", async () => {
    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "supabase";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    let workspaceChecks = 0;
    const workspace = () => ({ auth: { getClaims: async () => {
      workspaceChecks++;
      return { data: null, error: null };
    } } });
    const headers = { cookie: "classio-staff-recovery=opaque-fixture" };

    for (const path of ["/staff/recovery", "/staff/recovery/callback", "/staff/recovery/action"]) {
      const response = await updateSupabaseSession(new NextRequest(`http://localhost:3000${path}`, { headers }), workspace);
      assert.equal(response.status, 200);
    }
    assert.equal(workspaceChecks, 0);
    for (const path of ["/teacher", "/management"]) {
      const response = await updateSupabaseSession(new NextRequest(`http://localhost:3000${path}`, { headers }), workspace);
      assert.equal(response.headers.get("location"), "http://localhost:3000/login");
    }
    await updateSupabaseSession(new NextRequest("http://localhost:3000/staff/recovery-other", { headers }), workspace);
    assert.equal(workspaceChecks, 3);
  });

  it("blocks /api/demo/* in supabase mode and preserves refreshed cookies + no-store on redirects", async () => {
    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "supabase";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

    const demoApiRes = await updateSupabaseSession(new NextRequest("http://localhost:3000/api/demo/state"));
    assert.equal(demoApiRes.status, 403);

    const mockFactory = (_url, _key, options) => ({
      auth: {
        getClaims: async () => {
          options.cookies.setAll([{ name: "sb-refreshed", value: "token-val", options: { path: "/" } }]);
          return { data: null, error: { message: "expired" } };
        },
      },
    });

    const redirectRes = await updateSupabaseSession(
      new NextRequest("http://localhost:3000/management"),
      mockFactory
    );
    assert.equal(redirectRes.status, 307);
    assert.equal(redirectRes.headers.get("location"), "http://localhost:3000/login");
    assert.equal(redirectRes.cookies.get("sb-refreshed")?.value, "token-val");
    assert.match(redirectRes.headers.get("cache-control") ?? "", /no-store/);

    const authedFactory = () => ({
      auth: {
        getClaims: async () => ({ data: { claims: { sub: "u1" } }, error: null }),
      },
    });
    const okRes = await updateSupabaseSession(
      new NextRequest("http://localhost:3000/management"),
      authedFactory
    );
    assert.equal(okRes.status, 200);
    assert.match(okRes.headers.get("cache-control") ?? "", /no-store/);

    for (const familyPath of ["/student", "/student/history", "/family/invite"]) {
      const blockedFamily = await updateSupabaseSession(
        new NextRequest(`http://localhost:3000${familyPath}`),
        authedFactory
      );
      assert.equal(blockedFamily.status, 307);
      assert.equal(blockedFamily.headers.get("location"), "http://localhost:3000/login?error=family_unavailable");
      assert.match(blockedFamily.headers.get("cache-control") ?? "", /no-store/);
    }

    const originalOnboarding = process.env.CLASSIO_FAMILY_ONBOARDING_ENABLED;
    const originalOptIn = process.env.CLASSIO_PARENT_ATTENDANCE_ENABLED;
    try {
      process.env.CLASSIO_PARENT_ATTENDANCE_ENABLED = "true";
      const attendance = await updateSupabaseSession(new NextRequest("http://localhost:3000/student"), mockFactory);
      assert.equal(attendance.status, 200);
      assert.match(attendance.headers.get("cache-control") ?? "", /no-store/);
      for (const path of ["/student/history", "/family/invite"]) {
        const blocked = await updateSupabaseSession(new NextRequest(`http://localhost:3000${path}`), authedFactory);
        assert.equal(blocked.headers.get("location"), "http://localhost:3000/login?error=family_unavailable");
      }
      process.env.CLASSIO_FAMILY_ONBOARDING_ENABLED = "true";
      const invite = await updateSupabaseSession(new NextRequest("http://localhost:3000/family/invite"), mockFactory);
      assert.equal(invite.status, 200);
      assert.equal(sanitizeInternalRedirect("/family/invite"), "/family/invite");
      assert.equal(sanitizeInternalRedirect("/family/invite/sub"), "/");
      assert.equal(sanitizeInternalRedirect("/family/invite?token=bad"), "/");
      process.env.CLASSIO_PARENT_ATTENDANCE_ENABLED = "false";
      assert.equal(sanitizeInternalRedirect("/family/invite"), "/");
    } finally {
      if (originalOnboarding === undefined) delete process.env.CLASSIO_FAMILY_ONBOARDING_ENABLED;
      else process.env.CLASSIO_FAMILY_ONBOARDING_ENABLED = originalOnboarding;
      if (originalOptIn === undefined) delete process.env.CLASSIO_PARENT_ATTENDANCE_ENABLED;
      else process.env.CLASSIO_PARENT_ATTENDANCE_ENABLED = originalOptIn;
    }
  });
});

it("family modules opt in independently and keep unrelated routes closed", () => {
  const flags = ["CLASSIO_PARENT_ATTENDANCE_ENABLED", "CLASSIO_FAMILY_LEARNING_ENABLED", "CLASSIO_FAMILY_MESSAGING_ENABLED"];
  const saved = flags.map(key => process.env[key]);
  try {
    for (const key of flags) delete process.env[key];
    assert.deepEqual(enabledFamilyModules(), []);
    for (const [index, module] of ["attendance", "learning", "messages"].entries()) {
      process.env[flags[index]] = "true";
      assert.deepEqual(enabledFamilyModules(), [module]);
      assert.equal(sanitizeInternalRedirect("/student"), "/student");
      assert.equal(sanitizeInternalRedirect("/student/fees"), "/");
      delete process.env[flags[index]];
    }
  } finally {
    flags.forEach((key,i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    });
  }
});

describe("Phase 3 Logout Route & MFA Helpers", () => {
  const originalMode = process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = "supabase";
  });

  afterEach(() => {
    if (originalMode !== undefined) process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE = originalMode;
    else delete process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE;
  });

  it("rejects cross-origin POST, handles same-origin POST, fails on signOut error, and does not export GET", async () => {
    assert.equal("GET" in logoutRoute, false);
    assert.equal("PUT" in logoutRoute, false);
    assert.equal("DELETE" in logoutRoute, false);

    const crossOriginReq = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "https://evil.com" },
    });
    const crossRes = await handleLogoutPost(crossOriginReq);
    assert.equal(crossRes.status, 403);

    const sameOriginReq = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "http://localhost:3000" },
    });
    const okRes = await handleLogoutPost(sameOriginReq, async () => ({
      auth: { signOut: async () => ({ error: null }) },
    }));
    assert.equal(okRes.status, 200);

    const failRes = await handleLogoutPost(sameOriginReq, async () => ({
      auth: { signOut: async () => ({ error: new Error("network down") }) },
    }));
    assert.equal(failRes.status, 503);
  });

  it("handles MFA factor selection, verification code validation, and unavailable factor recovery", () => {
    assert.equal(isValidTotpCode("123456"), true);
    assert.equal(isValidTotpCode("123 456"), true);
    assert.equal(isValidTotpCode("12345"), false);
    assert.equal(isValidTotpCode("abcdef"), false);

    assert.deepEqual(
      selectMfaAction([
        { id: "u1", status: "unverified" },
        { id: "v1", status: "verified" },
      ]),
      { kind: "challenge", factorId: "v1" }
    );
    assert.deepEqual(selectMfaAction([{ id: "u1", status: "unverified" }]), {
      kind: "enroll",
      staleUnverifiedIds: ["u1"],
    });

    assert.equal(
      classifyMfaVerifyError({ status: 404, message: "Factor not found" }).kind,
      "factor_unavailable"
    );
    assert.equal(
      classifyMfaVerifyError({ status: 422, message: "Invalid TOTP code" }).kind,
      "invalid_code"
    );
  });
});
