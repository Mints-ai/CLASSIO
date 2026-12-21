# Guardian & Administrator Account Recovery Runbook

> **Security rule:** Never record passwords, TOTP secrets, recovery codes, invitation tokens, or personal pupil records in logs, tickets, or shared chat. Record only the non-sensitive operator reference, timestamp, actor, and outcome.

---

## 1. Guardian Lost Mailbox Access

Use this procedure when an active verified guardian can no longer access the email address registered for their Classio family account.

### Prerequisites
- Requesting operator is an authorized **school administrator** signed in at **AAL2** (MFA verified) for the same school.
- Do **not** change a guardian's login email without out-of-band identity verification against school enrolment records.

### Procedure
1. **Verify identity out of band**
   - Confirm the guardian's identity in person or via the school's verified contact channel on file (not solely via the new email address).
   - Confirm which pupils the guardian is authorized to access (check for any `custody_restricted` links).
2. **Revoke prior access**
   - In **Management → Families**, revoke the affected child link(s) (`admin_revoke_family_student_link`) with reason `"Guardian lost mailbox access"`.
   - If the compromised or inaccessible household account must be blocked entirely, suspend the family account (`admin_set_family_status` → `suspended`).
   - If there are any unused pending invitations for the old email, revoke them (`admin_revoke_family_invitation`).
   - If the old mailbox may be compromised, sign out the old Auth user globally from **Supabase Dashboard → Authentication → Users** (or privileged Admin API).
3. **Issue a new invitation to the verified replacement email**
   - Create a fresh family invitation (`issue_family_invitation` or `reissue_family_invitation`) using the verified replacement email.
   - Deliver the one-time 64-character school code privately to the verified guardian (expires in 48 hours).
4. **Confirm activation & isolation**
   - Guardian activates on `/family/invite` using the new confirmed email and one-time code.
   - For additional children beyond the initial invited child, separately verify each link in **Management → Families**.
   - Confirm the old account/link can no longer read attendance, learning posts, messages, or private attachments.
5. **Record audit entry**
   - Record date/time (IST), operator name, school code, masked reference (old vs. new link ID), and verification method.

---

## 2. Administrator Lost MFA Device

Use this procedure when a `school_admin` loses access to the phone or authenticator app holding their TOTP factor.

### Prerequisites
- Performed only by a **designated platform/Supabase operator** (or a second verified AAL2 administrator for out-of-band identity confirmation).
- Never bypass AAL2 checks or downgrade the administrator's role to `teacher` as a workaround.

### Procedure
1. **Verify identity out of band**
   - Confirm the administrator's identity via an approved secondary channel (for example, school head/principal confirmation or in-person verification).
   - Confirm whether the lost device could be compromised (stolen vs. replaced/wiped).
2. **Revoke active sessions**
   - In **Supabase Dashboard → Authentication → Users**, locate the administrator's UID and revoke/sign out all active sessions (global sign-out).
3. **Remove the lost TOTP factor(s)**
   - Remove the lost verified TOTP factor via the privileged Supabase Admin API (`auth.admin.mfa.deleteFactor`) or **Supabase Dashboard → Authentication → Users → MFA Factors**.
   - Confirm no stale/unverified TOTP factors remain attached to the account.
   - If the device was stolen or compromised, also reset the administrator's password via the staff recovery flow (`/staff/recovery`) before re-enrolment.
4. **Force fresh MFA enrolment**
   - Have the administrator sign in at `/login` with their verified email and password.
   - Because their role is `school_admin` at `aal1`, `/mfa` automatically forces enrolment of a new TOTP factor (QR code + 6-digit verification).
   - Confirm the administrator reaches `/management` only after verifying at `aal2`.
5. **Record audit entry**
   - Record date/time (IST), operator identity, target school code and staff ID, reason (`lost` vs. `compromised` device), whether password was reset, and confirmation that the new TOTP factor was verified at `aal2`.

---

## 3. Recovery Verification Checklist

- [ ] Guardian old link revoked and denied fresh reads/downloads
- [ ] Guardian replacement invite redeemed with new confirmed email only
- [ ] Admin old sessions terminated and old TOTP factor removed
- [ ] Admin re-enrolled new TOTP factor and verified AAL2 access to `/management`
- [ ] Audit log completed with no secrets, tokens, or pupil data
