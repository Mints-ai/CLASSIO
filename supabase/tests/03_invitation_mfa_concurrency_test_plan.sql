-- ============================================================================
-- CLASSIO DB Test Plan 03: Live Auth OTP, TOTP MFA & Multi-Connection Concurrency
-- ============================================================================
-- Status in Phase 1.2: DEFERRED TO PHASES 2, 3, AND 6 (NOT EXECUTED).
-- Requires live Supabase Auth (real OTP delivery/confirmation, real TOTP MFA
-- enrollment/challenge, and parallel database connections).
-- (Note: Single-session SQL invitation redemption & lifecycle tests are in
--  supabase/tests/04_invitation_and_lifecycle_test.sql.)
-- ============================================================================

-- Case A: Real Passwordless OTP Delivery & Recipient Binding (Phase 2 / Phase 6)
--   1. Issue invitation for 'sharma.family@example.com'.
--   2. Sign in via Supabase Auth OTP as a different email -> call redeem_family_invitation.
--   Expected: Fails with ERRCODE '42501' ('Authenticated email does not match confirmed invitation recipient').
--   3. Complete real OTP flow for 'sharma.family@example.com' -> call redeem_family_invitation.
--   Expected: Succeeds and returns status = 'active'.

-- Case B: Multi-Connection Concurrent Invitation Redemption Race Condition (Phase 2 / Phase 6)
--   1. Open two concurrent database sessions authenticated as 'sharma.family@example.com'.
--   2. Execute public.redeem_family_invitation('dev-sharma-invite-token') simultaneously in both connections.
--   Expected:
--     - Connection 1 succeeds (acquires FOR UPDATE locks on families -> link -> invitation).
--     - Connection 2 blocks until Connection 1 commits, then fails with ERRCODE '23505' or 'P0005'.

-- Case C: Real TOTP MFA (aal1 -> aal2) Enforcement (Phase 3)
--   1. Sign in as school_admin with password only (session JWT has aal = 'aal1').
--   2. Verify admin RPCs and RLS policies deny access.
--   3. Complete TOTP MFA challenge (session JWT upgrades to aal = 'aal2').
--   4. Verify admin RPCs and RLS policies succeed.
