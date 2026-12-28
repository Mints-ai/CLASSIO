# Hosted Supabase Schema Audit Guide

This guide describes [hosted_audit_readonly.sql](../../supabase/checks/hosted_audit_readonly.sql), a strictly read-only catalog audit derived from the authoritative 18-migration CLASSIO Web baseline (`202612020001` through `202612170001`: 43 tables, 39 RLS-enabled `public` tables, 109 routines).

> **Important:** This script checks **catalog metadata only**. It does **not** prove runtime authorization, RLS effectiveness, Auth/SMTP configuration, MFA enforcement, or managed Storage download/revocation behavior.

## Safety guarantees

- Runs inside `BEGIN READ ONLY; ... ROLLBACK;` with `SET LOCAL statement_timeout = '30s';`.
- Never executes DDL, DML, temp-table creation, or migration-ledger repairs.
- Never invokes application routines (including `is_staff_only_pilot_mode()` or any `SECURITY DEFINER` function).
- Never reads student, family, staff, message, attendance, Auth user, or credential records.
- Reads only `pg_catalog`, `information_schema`, `pg_policy`, `supabase_migrations.schema_migrations` numeric versions, `public.deployment_settings` (`key = 'staff_only_pilot'` only), and `storage.buckets` metadata for `classio-learning`.
- Guards optional schemas/tables (`supabase_migrations`, `storage`, `public.deployment_settings`) via `to_regclass(...)` and `query_to_xml(...)` so missing objects report `missing` instead of aborting.

## How to run (operator-approved environments only)

Do **not** run this script against hosted environments without project-owner approval.

1. Open the target project's SQL Editor (or connect with `psql` using an approved read-only / operator role).
2. Paste and run the full contents of [supabase/checks/hosted_audit_readonly.sql](../../supabase/checks/hosted_audit_readonly.sql).
3. Export the single returned result set as **CSV** or **JSON** and store the raw export **outside Git** in the team's restricted handover location.
4. Record the target label (do not include credentials or private URLs), date, operator role, and reviewed summary in your reconciliation sign-off log.

```powershell
# Example with psql against a disposable local PostgreSQL instance only:
psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 --csv -f supabase/checks/hosted_audit_readonly.sql > local-audit.csv
```

## Output format

Every row has seven columns:

| Column | Meaning |
| --- | --- |
| `section` | Category (`meta`, `summary`, `migration_ledger`, `table_shape`, `rls_status`, `column_drift`, `routine_signature`, `function_security`, `policy`, `compatibility_object`, `pilot_setting`, `storage_bucket`, `storage_policy`, `unexpected_object`) |
| `object_schema` | Schema name (e.g., `public`, `staff_activation`, `staff_recovery`, `storage`, `supabase_migrations`) |
| `object_name` | Table, `table.column`, routine signature, policy name, or migration version |
| `expected` | Expected baseline value or rule |
| `actual` | Observed catalog value or `missing` / `absent` |
| `status` | `ok`, `info`, `warning`, `missing`, `mismatch`, `unexpected`, or `pending_runtime` |
| `detail` | Additional non-sensitive context (counts, flags, `secdef`, `search_path`, effective grants) |

## Interpreting key results

- **`summary / migration_ledger_coverage`:** Compares the 18 expected numeric versions against `supabase_migrations.schema_migrations`. `mismatch` (e.g., `0` of `18`) means **unreconciled migration history**. Do **not** blindly replay migrations or insert ledger rows without version-by-version operator review and an isolated restore rehearsal.
- **`table_shape` / `column_drift`:** Confirms table presence, column counts, and base column types across `public` (39 tables), `staff_activation` (2), and `staff_recovery` (2). Type aliases (such as `timestamptz` vs `timestamp with time zone`) are normalized where safe; inspect any `mismatch` row manually.
- **`rls_status`:** Reports only expected `public` tables that are missing, have `rls_enabled = false`, or have `0` policies. Absence of rows here means all 39 expected `public` tables have RLS enabled and at least one policy.
- **`routine_signature` / `function_security`:** Confirms all 109 expected routine signatures (`public`: 105, `staff_activation`: 4), checks `SECURITY DEFINER` parity and pinned `search_path`, and flags unexpected `PUBLIC`/`anon` `EXECUTE` grants on internal schemas (`staff_activation`, `staff_recovery`).
- **`compatibility_object`:** Audits the 13 known mobile compatibility RPCs, 14 mobile compatibility relations, and 5 missing mobile contracts (`accept_invite`, `current_guardian_id`, `register_device`, `remove_device`, `delete_guardian_account`). `warning` highlights `PUBLIC`/`anon` `EXECUTE` on compatibility RPCs or missing `authenticated` `SELECT` on compatibility relations.
- **`pilot_setting`:** Reads `public.deployment_settings` directly for `key = 'staff_only_pilot'`. Migration default is `true` (staff-only pilot ON).
- **`storage_bucket` / `storage_policy`:** Confirms `classio-learning` is private (`public=false`), 25 MiB limit (`26214400`), allowed MIME types (`application/pdf,video/mp4,video/webm`), and lists `storage.objects` policies.
- **`unexpected_object`:** Surfaces non-baseline tables, views, or routines (for example, Supabase's `rls_auto_enable()` event trigger helper) for provenance review.

## Limitations & required follow-up

1. **Routine bodies are not diffed:** A matching signature, owner, and `search_path` cannot prove the deployed function body matches the migration SQL verbatim.
2. **Runtime authorization is not tested:** Execute the isolated SQL suites in [supabase/tests](../../supabase/tests) (all except live plan `03`) and synthetic two-school real-role browser/API checks separately.
3. **Managed Auth/SMTP/Edge Functions are out of scope:** Verify invite-only signup, SMTP delivery, redirect allowlists, MFA recovery, and deployed Edge Functions directly in the Supabase dashboard.
4. **Local validation record (2026-12-28):** Executed against a disposable local Supabase PostgreSQL 15.8 stack (`supabase@2.75.0`, isolated temp project outside Git) with all 18 authoritative migrations applied:
   - Full baseline: exited `0` with `ON_ERROR_STOP=1`, matching **18/18** migration versions, **43/43** tables, **396/396** expected columns, **109/109** routine signatures, **39/39** RLS-enabled `public` tables, `staff_only_pilot=true`, and private `classio-learning` bucket metadata with **0** warnings, mismatches, missing, or unexpected rows.
   - Empty DB scenario (missing `supabase_migrations`, `storage`, `public` objects): exited `0` without crashing and reported `ledger_missing`, `storage_schema_missing`, `table_missing`, `0/43` tables, and `0/109` routines.
   - Controlled drift scenario: detected missing ledger version (`202612170001`), missing table (`attendance_drafts`), disabled RLS (`academic_years`), column type drift (`schools.name`), `PUBLIC`/`anon` `EXECUTE` on a compatibility RPC (`report_message`), `staff_only_pilot=false`, `public=true` bucket, and unexpected routine (`rls_auto_enable`).
   - Repeatability: two consecutive runs produced identical SHA-256 CSV output.
   - SQL regression suites `01`, `02`, `04`–`19` (excluding live plan `03`): **18/18 passed** with `supabase/seed/dev_seed.sql`.
