# Operator-assisted staff administrator MFA recovery

An administrator who still has a verified authenticator should use it during normal recovery. If all verified factors are unavailable, stop self-service recovery and open a restricted support case. Keep the account's role, school assignment and MFA requirements in place.

## Verify and approve

1. A school-authorized contact opens the case through the established support channel. Record the case ID, school ID and target Auth user ID. Confirm that the user is an active administrator in the named school and that the case refers to that exact account.
2. Verify the administrator through a previously registered independent channel and the school's designated approver. An email from the account being recovered is insufficient evidence. Record the verification method and outcome in the case without copying identity documents, authentication links or credentials into it.
3. Obtain approval from the designated school approver and an authorized Auth operator. Record both identities and the time of approval. The operator confirms the project, user, affected factor IDs and the agreed supervised recovery window. If the school's only approver is the affected account holder, escalate through the school's established alternate authority.

## Replace the lost factor

1. If compromise is suspected, follow the incident procedure first. This includes containing access and assessing existing sessions before any factor is removed. An account that remains deactivated follows the offboarding procedure and needs separate authorization for reactivation.
2. Use the approved Supabase operator controls in the supervised window. Revoke existing refresh sessions, verify the target factor IDs a second time, and remove only the approved lost factors. Record each action and outcome in the restricted case. Avoid creating an unsupervised interval with no verified factor.
3. Have the verified administrator sign in through the normal staff route and enroll a replacement authenticator. They enter the verification code themselves. Verify that their session reaches AAL2 and that an AAL1 session still cannot enter Management or invoke administrator operations. Keep the case open if enrollment or either access check fails.
4. Verify that the user can log out and return with the new factor. Notify the administrator through the established contact channel. Record factor replacement, session revocation, re-enrollment and the final access checks in the case. If the window ends without a verified factor, follow the school's access containment procedure and escalate the case.

Revoking refresh sessions blocks renewal. An already issued access JWT can remain usable until it expires, depending on the endpoint's authorization checks. Record the configured expiry and keep containment in effect for the necessary window. Never put passwords, QR codes, authenticator seeds, recovery links or session tokens in the support case.
