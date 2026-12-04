# Mobile integration contract and roadmap

CLASSIO owns the shared Supabase schema, policies and backend contracts. The mobile collaborator can work independently against a reviewed contract and an approved development project. Web backend integration takes priority for shared changes. This handover is based exclusively on the CLASSIO repository.

## Mobile handoff

1. Coordinate a development project and synthetic family fixtures with the owner. Use its URL, publishable key and individual approved test identities. Keep environment and session material local to the platform. Use secure device session storage and avoid telemetry that captures tokens, TOTP data, invitation URLs or child records.
2. The V1 family identity is one Auth login bound to one school-scoped family with one or more verified children. The schema allows separate family accounts to link to the same child. Students and guardian contact records have no independent login. Resolve the family and verified child list from Supabase after authentication. A selected child ID is a display preference and each backend read still requires authorization.
3. **Implemented web invitation flow.** Phase 8 includes administrator issue and reissue, invited-email verification, and activation. Call `redeem_family_invitation` with `{ p_token: originalInvitationToken }` from the verified recipient session. The RPC hashes the original internally. Verify delivery, callback allowlisting, hosted signup restrictions and the Auth hook before relying on this contract. [Phase 8 handover](phase8-communications.md)
4. Initial redemption activates one family and its invited child link. Additional links require administrator verification. Use `get_my_family_children` for current-child and class information, and validate its role behavior before a mobile rollout. The family role has no direct `classes` access through RLS.
5. An expired or missing invitation requires a distinct recovery flow. Expiry rejection does not transition the pending row automatically. A reissue flow must handle the one-pending-per-family rule and avoid claiming an account already bound to a family. Check revocation and suspension on fresh reads and clear child-specific caches when selected child, sign-in, or relationship changes.
6. Delay device registration and push until privacy and revocation semantics are agreed. Existing device records support ownership and push-token metadata. Device revocation is separate from Auth session termination. Phase 8 provides messaging, learning and private attachment contracts. Validate them with real roles and managed Storage before reusing them for mobile.

### Gates before dependent work

- Staff-only relationship and guardian notes must have a restricted projection or equivalent database controls before family screens can expose related rows. In the current migration, family reads of eligible link rows include notes and custody contact roles.
- Review direct teacher guardian-row grants, contact minimization and family suspension together. The teacher direct-row helper and the narrow teacher contact RPC use different active-family checks.
- Decide historical enrollment and teacher assignment boundaries for year rollover, transfers and bound dates.
- Verify family child-link revocation against all derived reads, cached views, live conversations and authorized attachment downloads. Existing link revocation triggers cover child contact links and tied pending invitations.
- Define lost-device administrator MFA recovery, replacement factors, and explicit logout, device and Auth session revocation rules. Revalidate these with disposable identities.
- Verify the Phase 8 participant, audience, publication and private object policies with real roles. File-content scanning, retention and cleanup remain pilot requirements.

## Remaining development

| Order | Deliverable |
| --- | --- |
| Accepted checkpoints | Phase 3.3 foundation `a3fc334`, first integration `1a62701`, and open pinned Phase 8 merge `48227c6` are accepted at their recorded development scopes. Phase 8 targeted staff and demo checks and hosted catalog inspection passed. [Evidence and limits](validation.md#phase-8-development-acceptance-for-48227c6) |
| Academic workspaces | The team snapshot implements live current-year staff and class reads and assigned teacher rosters. Staff provisioning and assignment management remain pending. |
| Admissions and attendance | Live admissions, enrolment, teacher notifications and daily attendance are implemented. Validate the combined flow and permissions. Permanent records, historical enrollment rules and guardian management still need review. |
| Family access | Existing account sign-in, current-child views, and Phase 8 invitation issue, reissue and activation are implemented. Verify hosted signup and Auth hook rules, delivery and lifecycle. Family logout and account switching need error handling. |
| Operational modules | The team snapshot implements timetable, manual fees, transport and assessments. Combined role-based and workflow validation remains pending. Live payment processing stays outside V1. |
| Phase 8 communications and learning | Live messaging, approvals, learning responses and private attachments are implemented. Actual-role cross-school, cross-child and participant authorization, SQL suites 08/09, and managed Storage remain to be verified. |
| Pending fixes and release gates | Demo reset and teacher identity mapping, file-content scanning and retention, ledger reconciliation, complete demo-to-live parity, and production build verification in team CI remain open. |

UI parity review, synthetic test fixture design, isolated CI and test tooling, and mobile contract/prototype work with synthetic data can proceed in parallel. Coordinate real-role tests against an approved target and keep hosted provisioning, authorization and migration changes under separate review. [Phase 8 release requirements](phase8-communications.md#remaining-verification-and-release-requirements)

Preserve the existing dashboard layouts, navigation, forms and role-specific workflows when connecting live data. Use tenant-scoped records, transactional operations and cross-role acceptance cases. [Deferred SQL](../../supabase/drafts/deferred_operations_messaging_storage.sql)
