# Mobile integration contract and roadmap

CLASSIO owns the shared Supabase schema, policies and backend contracts. The mobile collaborator can work independently against a reviewed contract and an approved development project. Web backend integration takes priority for shared changes. This handover is based exclusively on the CLASSIO repository.

## Mobile handoff

1. Coordinate a development project and synthetic family fixtures with the owner. Use its URL, publishable key and individual approved test identities. Keep environment and session material local to the platform. Use secure device session storage and avoid telemetry that captures tokens, TOTP data, invitation URLs or child records.
2. The V1 family identity is one Auth login bound to one school-scoped family with one or more verified children. The schema allows separate family accounts to link to the same child. Students and guardian contact records have no independent login. Resolve the family and verified child list from Supabase after authentication. A selected child ID is a display preference and each backend read still requires authorization.
3. **Planned invitation flow.** An approved server workflow provisions invited Auth access and sends a recipient-bound CLASSIO invitation. Authenticate the invited family by email or phone OTP under the project's signup restrictions. Verify the recipient, then call `redeem_family_invitation` with `{ p_token: originalInvitationToken }` in that authenticated session. The RPC hashes the original internally. The older foundation note's `p_token_hash` parameter is stale. Invitation issuance, delivery, recovery and app integration remain pending. [Active RPC](../../supabase/migrations/202612020003_invitation_redemption_and_device_rpcs.sql#L16)
4. Treat initial redemption as activation of one family and its invited child link. Additional child links are verified by an authorized school administrator. Use `family_student_links`, `students` and `student_enrollments` under RLS. Provide a backend projection for child class information before depending on it. The current family role has no direct `classes` grant through RLS.
5. An expired or missing invitation requires a distinct recovery flow. Expiry rejection does not transition the pending row automatically. A reissue flow must handle the one-pending-per-family rule and avoid claiming an account already bound to a family. Check revocation and suspension on fresh reads and clear child-specific caches when selected child, sign-in, or relationship changes.
6. Delay device registration and push until privacy and revocation semantics are agreed. Existing device records support ownership and push-token metadata. Device revocation is separate from Auth session termination. Attachment uploads, notifications, posts, homework, messages and other operational records require additional migrations and API contracts.

### Gates before dependent work

- Staff-only relationship and guardian notes must have a restricted projection or equivalent database controls before family screens can expose related rows. In the current migration, family reads of eligible link rows include notes and custody contact roles.
- Review direct teacher guardian-row grants, contact minimization and family suspension together. The teacher direct-row helper and the narrow teacher contact RPC use different active-family checks.
- Decide historical enrollment and teacher assignment boundaries for year rollover, transfers and bound dates.
- Verify family child-link revocation against all derived reads, cached views, future messages and signed asset URLs. Current link revocation triggers cover child contact links and tied pending invitations.
- Define lost-device administrator MFA recovery, replacement factors, and explicit logout, device and Auth session revocation rules. Revalidate these with disposable identities.
- Harden deferred post, message and attachment SQL, in particular tenant-safe foreign keys, participant validation, audience and publication checks, private object linkage and stale access after relationship changes.

## Remaining development

| Order | Deliverable |
| --- | --- |
| Phase 3.3 closeout | Accepted on the tested local snapshot. The operator confirmed the restored-mode smoke and fixture cleanup. Reconcile the newer remote work before sharing the follow-up commit. |
| Phase 4 | Reconnect existing Classes & Staff and assigned teacher class views to live school, year and staff records. Provide staff provisioning and scoped assignment workflows. |
| Phase 5 | Student registration, permanent records and enrollment history, guardian contact management and approved invitation issuance. |
| Phase 6 | Family OTP, recipient-bound redemption, child selection, additional links and revocation. Define the web and mobile family acceptance matrix. |
| Proposed operations sequence | Shared timetable, official attendance and absence queues, and scoped observations. Then hardened posts, approvals, class notices, homework progress, messaging and private attachments. |
| After data dependencies | Assessment reports and exports, manual fee ledger, transport and any approved event/club features. Live payment processing stays outside V1. |

This sequence lists dependencies from the accepted foundation. The newer remote branch already contains operational and family-facing implementation candidates. Review and validate those modules against the shared contracts before scheduling additional implementation. UI regression coverage, isolated CI and test tooling, and mobile contract/prototype work with synthetic data can proceed in parallel.

Preserve the existing dashboard layouts, navigation, forms and role-specific workflows when connecting live data. Use tenant-scoped records, transactional operations and cross-role acceptance cases. [Deferred SQL](../../supabase/drafts/deferred_operations_messaging_storage.sql)
