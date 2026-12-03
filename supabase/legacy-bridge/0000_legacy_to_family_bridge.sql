-- ============================================================================
-- CLASSIO Legacy Bridge (Forward-Only Strategy for Existing Databases)
-- ============================================================================
-- IMPORTANT:
--   - DO NOT run on a fresh Supabase project (use supabase/migrations/ directly).
--   - DO NOT run automatically; deployment status of 0001_classio_parent_schema.sql
--     is unverified.
--   - Take a full database backup (pg_dump / Supabase automated backup) BEFORE
--     running this script.
--   - NEVER auto-merge legacy guardians into families by name, email, or phone.
-- ============================================================================

begin;

-- 1. Create isolated archive schema and restrict all client access
create schema if not exists legacy_v0;
revoke all on schema legacy_v0 from public, anon, authenticated;

-- 2. Drop legacy unhardened helper function if present
drop function if exists public.current_guardian_id() cascade;

-- 3. Move ALL legacy public tables (including schools) into legacy_v0
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'guardian_devices',
    'notification_settings',
    'notice_reads',
    'homework_progress',
    'guardian_students',
    'revoked_sessions',
    'posts',
    'students',
    'guardians',
    'schools'
  ] loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) and not exists (
      select 1 from information_schema.tables
      where table_schema = 'legacy_v0' and table_name = tbl
    ) then
      execute format('alter table public.%I set schema legacy_v0', tbl);
      execute format('revoke all on legacy_v0.%I from public, anon, authenticated', tbl);
    end if;
  end loop;
end $$;

-- 4. Post-migration manual staging steps (after applying 202612020001..0003):
--    a) Preserve legacy_v0.schools.id -> public.schools(id, code, name).
--    b) Create initial academic_years + classes from distinct legacy_v0.students(school_id, class_id, class_name).
--    c) Preserve legacy_v0.students.id -> public.students + public.student_enrollments.
--    d) Stage 1:1 pending families per legacy_v0.guardians WITHOUT auto-merging:
--       - Preserve auth.users(id) via legacy_v0.guardians.user_id when present.
--       - Create family_guardians contact row + family_student_links(status='pending')
--         requiring explicit school_admin verification before granting access.
--    e) Map legacy_v0.guardian_devices -> public.family_devices.
--    f) Rollback procedure: restore pre-bridge backup or move legacy_v0.* back to public.*
--       before any new production writes occur.

commit;
