-- ============================================================================
-- CLASSIO Synthetic Development Seed Data (SEPARATE FROM PRODUCTION MIGRATIONS)
-- ============================================================================
-- Hardened in Phase 1.1:
--   - All UUIDs strictly lowercase hexadecimal ([0-9a-f])
--   - Fixed Sunrise teacher1 school_id in INSERT (removed post-insert UPDATE)
--   - Added synthetic unlinked Sharma auth.users row for invitation redemption test
--   - Contains ONLY fictional test data; do NOT run in production
-- ============================================================================

begin;

set local search_path = public, extensions, pg_temp;

-- Synthetic auth.users (for local/dev Supabase testing only)
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('10000000-0000-0000-0000-000000000001', 'admin1@sunrise.example.edu', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('10000000-0000-0000-0000-000000000002', 'teacher1@sunrise.example.edu', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('10000000-0000-0000-0000-000000000003', 'teacher2@sunrise.example.edu', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('10000000-0000-0000-0000-000000000004', 'nair.family@example.com', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('10000000-0000-0000-0000-000000000005', 'sharma.family@example.com', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('10000000-0000-0000-0000-000000000006', 'coparent.nair@example.com', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('20000000-0000-0000-0000-000000000001', 'admin1@oakridge.example.edu', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('20000000-0000-0000-0000-000000000002', 'teacher1@oakridge.example.edu', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('20000000-0000-0000-0000-000000000003', 'thomas.family@example.com', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- 1. Two independent schools
insert into public.schools (id, code, name, status) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'SUNRISE-01', 'Sunrise Public School', 'active'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'OAKRIDGE-02', 'Oakridge Academy', 'active')
on conflict (id) do nothing;

-- 2. User profiles (Note: 10000000-...-0005 has NO user_profile yet; created on invite redemption)
insert into public.user_profiles (id, school_id, role, full_name, email, status) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'school_admin', 'Dr. Kavita Rao', 'admin1@sunrise.example.edu', 'active'),
  ('10000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'teacher', 'Ms. Meera Joseph', 'teacher1@sunrise.example.edu', 'active'),
  ('10000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'teacher', 'Mr. Ravi Kumar', 'teacher2@sunrise.example.edu', 'active'),
  ('10000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'family', 'Nair Family', 'nair.family@example.com', 'active'),
  ('10000000-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000001', 'family', 'Co-Parent Household', 'coparent.nair@example.com', 'active'),
  ('20000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'school_admin', 'Mr. Arvind Sen', 'admin1@oakridge.example.edu', 'active'),
  ('20000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'teacher', 'Ms. Elena Roy', 'teacher1@oakridge.example.edu', 'active'),
  ('20000000-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'family', 'Thomas Family', 'thomas.family@example.com', 'active')
on conflict (id) do nothing;

-- 3. Staff (All Sunrise staff consistently use aaaaaaaa-0000-0000-0000-000000000001)
insert into public.school_staff (id, school_id, user_id, staff_role, full_name, email, title, is_active) values
  ('a1111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'school_admin', 'Dr. Kavita Rao', 'admin1@sunrise.example.edu', 'Principal', true),
  ('a1111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'teacher', 'Ms. Meera Joseph', 'teacher1@sunrise.example.edu', 'Class 4A Teacher', true),
  ('a1111111-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'teacher', 'Mr. Ravi Kumar', 'teacher2@sunrise.example.edu', 'Class 2A Teacher', true),
  ('b1111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'school_admin', 'Mr. Arvind Sen', 'admin1@oakridge.example.edu', 'Headmaster', true),
  ('b1111111-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'teacher', 'Ms. Elena Roy', 'teacher1@oakridge.example.edu', 'Class 1A Teacher', true)
on conflict (id) do nothing;

-- 4. Academic years
insert into public.academic_years (id, school_id, name, start_date, end_date, is_current) values
  ('aa202500-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '2025-2026', '2025-06-01', '2026-04-30', false),
  ('aa202600-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', '2026-2027', '2026-06-01', '2027-04-30', true),
  ('bb202600-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', '2026-2027', '2026-06-01', '2027-04-30', true)
on conflict (id) do nothing;

-- 5. Academic-year-specific classes
insert into public.classes (id, school_id, academic_year_id, grade_code, name, subject_focus) values
  ('ac202500-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aa202500-0000-0000-0000-000000000001', '3A', 'Class 3A (2025-26)', 'EVS & Maths'),
  ('ac202600-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aa202600-0000-0000-0000-000000000002', '4A', 'Class 4A', 'Maths & Reading'),
  ('ac202600-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'aa202600-0000-0000-0000-000000000002', '2A', 'Class 2A', 'Place Value'),
  ('bc202600-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'bb202600-0000-0000-0000-000000000001', '1A', 'Class 1A', 'Phonics')
on conflict (id) do nothing;

-- 6. Teacher class assignments
insert into public.teacher_class_assignments (school_id, academic_year_id, class_id, staff_id, is_primary) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aa202600-0000-0000-0000-000000000002', 'ac202600-0000-0000-0000-000000000001', 'a1111111-0000-0000-0000-000000000002', true),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aa202600-0000-0000-0000-000000000002', 'ac202600-0000-0000-0000-000000000002', 'a1111111-0000-0000-0000-000000000003', true),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bb202600-0000-0000-0000-000000000001', 'bc202600-0000-0000-0000-000000000001', 'b1111111-0000-0000-0000-000000000002', true)
on conflict do nothing;

-- 7. Students (Permanent identities)
insert into public.students (id, school_id, admission_code, full_name, status) values
  ('51111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'CLASS-401', 'Anaya Nair', 'active'),
  ('51111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'CLASS-201', 'Rohan Nair', 'active'),
  ('51111111-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'CLASS-402', 'Kabir Sharma', 'active'),
  ('52222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'OAK-101', 'Mia Thomas', 'active')
on conflict (id) do nothing;

-- 8. Student enrollments (Historical + Current)
insert into public.student_enrollments (school_id, student_id, academic_year_id, class_id, roll_number, status, enrolled_at, ended_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000001', 'aa202500-0000-0000-0000-000000000001', 'ac202500-0000-0000-0000-000000000001', '14', 'promoted', '2025-06-01', '2026-04-30'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000001', 'aa202600-0000-0000-0000-000000000002', 'ac202600-0000-0000-0000-000000000001', '04', 'active', '2026-06-01', null),
  ('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000002', 'aa202600-0000-0000-0000-000000000002', 'ac202600-0000-0000-0000-000000000002', '07', 'active', '2026-06-01', null),
  ('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000003', 'aa202600-0000-0000-0000-000000000002', 'ac202600-0000-0000-0000-000000000001', '09', 'active', '2026-06-01', null),
  ('bbbbbbbb-0000-0000-0000-000000000002', '52222222-0000-0000-0000-000000000001', 'bb202600-0000-0000-0000-000000000001', 'bc202600-0000-0000-0000-000000000001', '01', 'active', '2026-06-01', null)
on conflict do nothing;

-- 9. Families (Active multi-child, Pending new family, Active Co-Parent household, Active Oakridge family)
insert into public.families (id, school_id, family_code, family_name, status, auth_user_id, activated_at, created_by) values
  ('f1111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'FAM-1001', 'Nair Family', 'active', '10000000-0000-0000-0000-000000000004', now(), '10000000-0000-0000-0000-000000000001'),
  ('f1111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'FAM-1002', 'Sharma Family', 'pending', null, null, '10000000-0000-0000-0000-000000000001'),
  ('f1111111-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'FAM-1003', 'Co-Parent Household', 'active', '10000000-0000-0000-0000-000000000006', now(), '10000000-0000-0000-0000-000000000001'),
  ('f2222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'FAM-2001', 'Thomas Family', 'active', '20000000-0000-0000-0000-000000000003', now(), '20000000-0000-0000-0000-000000000001')
on conflict (id) do nothing;

-- 10. Non-login guardian contacts (UUIDs start with d1111111 / d2222222)
insert into public.family_guardians (id, school_id, family_id, relationship, full_name, phone, email, is_primary_contact) values
  ('d1111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', 'mother', 'Priya Nair', '+91-9000000001', 'nair.family@example.com', true),
  ('d1111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', 'father', 'Vikram Nair', '+91-9000000002', 'vikram.nair@example.com', false),
  ('d1111111-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000002', 'mother', 'Ritu Sharma', '+91-9000000003', 'sharma.family@example.com', true),
  ('d1111111-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', 'other', 'Restricted Contact', '+91-9000000099', 'restricted@example.com', false),
  ('d1111111-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000003', 'guardian', 'Meera Co-Parent', '+91-9000000005', 'coparent.nair@example.com', true),
  ('d2222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'f2222222-0000-0000-0000-000000000001', 'mother', 'Leena Thomas', '+91-9000000004', 'thomas.family@example.com', true)
on conflict (id) do nothing;

-- 11. Family-Student Links (UUIDs start with c1111111 / c2222222)
insert into public.family_student_links (id, school_id, family_id, student_id, relationship_note, status, verified_by, verified_at, revoked_by, revoked_at, revocation_reason) values
  ('c1111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000001', 'Daughter', 'verified', '10000000-0000-0000-0000-000000000001', now(), null, null, null),
  ('c1111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000002', 'Son', 'verified', '10000000-0000-0000-0000-000000000001', now(), null, null, null),
  ('c1111111-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000003', 'Temporary carpool guardian', 'revoked', null, null, '10000000-0000-0000-0000-000000000001', now(), 'Link corrected to Sharma Family'),
  ('c1111111-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000002', '51111111-0000-0000-0000-000000000003', 'Son', 'pending', null, null, null, null, null),
  ('c1111111-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000003', '51111111-0000-0000-0000-000000000002', 'Co-Parent verified link for Rohan', 'verified', '10000000-0000-0000-0000-000000000001', now(), null, null, null),
  ('c2222222-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'f2222222-0000-0000-0000-000000000001', '52222222-0000-0000-0000-000000000001', 'Daughter', 'verified', '20000000-0000-0000-0000-000000000001', now(), null, null, null)
on conflict (id) do nothing;

-- 12. Child-specific guardian links (pickup, custody_restricted, and co-parent household)
insert into public.student_guardian_links (school_id, student_id, family_id, guardian_id, contact_role, notes) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000002', 'f1111111-0000-0000-0000-000000000001', 'd1111111-0000-0000-0000-000000000002', 'pickup', 'Authorized afternoon pickup'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', 'd1111111-0000-0000-0000-000000000004', 'custody_restricted', 'Do not release or share with teacher'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000002', 'f1111111-0000-0000-0000-000000000003', 'd1111111-0000-0000-0000-000000000005', 'primary', 'Co-parent household primary contact')
on conflict do nothing;

-- 13. Pending family invitation (SHA-256 hash of synthetic token 'dev-sharma-invite-token')
insert into public.family_invitations (
  id, school_id, family_id, family_student_link_id,
  recipient_channel, recipient_email, token_hash,
  status, invited_by, expires_at
) values (
  'e1111111-0000-0000-0000-000000000001',
  'aaaaaaaa-0000-0000-0000-000000000001',
  'f1111111-0000-0000-0000-000000000002',
  'c1111111-0000-0000-0000-000000000004',
  'email',
  'sharma.family@example.com',
  encode(digest(convert_to('dev-sharma-invite-token', 'utf8'), 'sha256'), 'hex'),
  'pending',
  '10000000-0000-0000-0000-000000000001',
  now() + interval '7 days'
)
on conflict (id) do nothing;

commit;
