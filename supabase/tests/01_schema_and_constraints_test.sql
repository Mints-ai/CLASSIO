-- ============================================================================
-- CLASSIO DB Test 01: Schema, Composite Foreign Keys & Integrity Constraints
-- ============================================================================
-- Precondition: Migrations 0001..0003 and supabase/seed/dev_seed.sql applied.
-- Status in Phase 1.1: NOT EXECUTED (awaiting Supabase Cloud dev project in Phase 2).
-- Assertion pattern: Expected errors set v_blocked := true inside an inner block;
--                    assertion failures raise ERRCODE 'P9999' outside it so they
--                    can NEVER be swallowed by the expected-error handler.
-- ============================================================================

begin;

-- Fixture pre-check
do $$
begin
  if not exists (select 1 from public.schools where id = 'aaaaaaaa-0000-0000-0000-000000000001')
     or not exists (select 1 from public.families where id = 'f1111111-0000-0000-0000-000000000001' and status = 'active')
     or not exists (select 1 from public.students where id = '52222222-0000-0000-0000-000000000001') then
    raise exception 'ASSERTION FAILED: Required seed fixtures missing' using errcode = 'P9999';
  end if;
end $$;

-- Test 1: Duplicate family auth_user_id must fail (unique_violation 23505)
do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.families (school_id, family_code, family_name, status, auth_user_id, activated_at)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'FAM-DUP-1',
      'Duplicate Account Family',
      'active',
      '10000000-0000-0000-0000-000000000004',
      now()
    );
  exception
    when unique_violation then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Duplicate family auth_user_id was allowed' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Duplicate family auth_user_id rejected (23505)';
end $$;

-- Test 2: Cross-school student-family link must fail via composite FK (23503)
do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.family_student_links (school_id, family_id, student_id, status)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'f1111111-0000-0000-0000-000000000001',
      '52222222-0000-0000-0000-000000000001',
      'pending'
    );
  exception
    when foreign_key_violation then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Cross-school family_student_links was allowed' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Cross-school family_student_links rejected (23503)';
end $$;

-- Test 3: Invalid enrollment (class belongs to a different academic year) must fail (23503)
do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.student_enrollments (school_id, student_id, academic_year_id, class_id, roll_number, status)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      '51111111-0000-0000-0000-000000000003',
      'aa202500-0000-0000-0000-000000000001',
      'ac202600-0000-0000-0000-000000000001',
      '99',
      'active'
    );
  exception
    when foreign_key_violation then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Mismatched academic_year_id/class_id enrollment was allowed' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Invalid academic-year enrollment rejected (23503)';
end $$;

-- Test 4: Duplicate active/pending family_student_links must fail (23505)
do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.family_student_links (school_id, family_id, student_id, status, verified_by, verified_at)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'f1111111-0000-0000-0000-000000000001',
      '51111111-0000-0000-0000-000000000001',
      'verified',
      '10000000-0000-0000-0000-000000000001',
      now()
    );
  exception
    when unique_violation then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Duplicate active family_student_links was allowed' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Duplicate active family_student_links rejected (23505)';
end $$;

-- Test 5: Child-specific guardian link for revoked family-student link must fail (P0001)
do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.student_guardian_links (school_id, student_id, family_id, guardian_id, contact_role)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      '51111111-0000-0000-0000-000000000003',
      'f1111111-0000-0000-0000-000000000001',
      'd1111111-0000-0000-0000-000000000001',
      'pickup'
    );
  exception
    when sqlstate 'P0001' then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: student_guardian_links allowed for revoked link' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Inconsistent student_guardian_links rejected (P0001)';
end $$;

-- Test 6: Pending family cannot have non-null auth_user_id (23514 check_violation)
do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.families (school_id, family_code, family_name, status, auth_user_id)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'FAM-BAD-STATE',
      'Invalid Pending Family',
      'pending',
      '10000000-0000-0000-0000-000000000002'
    );
  exception
    when check_violation then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Pending family with auth_user_id was allowed' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Pending family with auth_user_id rejected (23514)';
end $$;

-- Test 7: school_staff role mismatch with user_profiles.role must fail (23503)
do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.school_staff (school_id, user_id, staff_role, full_name, email)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000004', -- family user_profile
      'teacher',
      'Mismatched Role',
      'mismatch@example.com'
    );
  exception
    when foreign_key_violation then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Mismatched school_staff.staff_role was allowed' using errcode = 'P9999';
  end if;
  raise notice 'PASS: school_staff role consistency enforced by composite FK (23503)';
end $$;

rollback;
