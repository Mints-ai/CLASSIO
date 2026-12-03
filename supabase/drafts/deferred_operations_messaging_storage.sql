-- ============================================================================
-- CLASSIO DEFERRED DRAFT (NON-EXECUTABLE — DO NOT PLACE IN supabase/migrations)
-- ============================================================================
-- Scope: Operational Features Deferred to Phase 8 (Posts, Homework, Notices,
--        Messaging, and Storage).
--
-- KNOWN DEFECTS TO FIX BEFORE PHASE 8 ACTIVATION:
--   1. Recursive thread_participants RLS policy (causes infinite recursion if
--      selecting from thread_participants inside thread_participants policy;
--      must use a SECURITY DEFINER helper is_thread_participant(school_id, thread_id)).
--   2. Thread participant insertion must verify legitimate student authorization
--      for every added participant (not just that creator owns the thread).
--   3. Stale thread access after family relationship revocation or account
--      suspension must be blocked in thread/message RLS policies.
--   4. homework_progress policies must validate that the referenced post is an
--      approved 'homework' post for the student's active class and academic year.
--   5. notice_reads policies must verify the family is authorized to read the
--      referenced notice (approved, matching school/class/enrollment).
--   6. Teacher posts INSERT/UPDATE policy must enforce author_staff_id matches
--      the caller's own active school_staff.id (preventing staff impersonation).
--   7. Approval audit identity (approved_by, approved_at) and valid status
--      transitions (draft -> pending_approval -> approved/changes_requested)
--      must be enforced via trigger and admin aal2 MFA.
--   8. Storage policies must not expose attachments for unapproved posts.
--   9. Attachment access must check explicit authorized post/record linkage
--      rather than class-level path prefixes alone.
--  10. Storage path parsing must guard against invalid UUID casts (regex check
--      before ::uuid to prevent 22P02 runtime errors).
-- ============================================================================

-- Draft SQL preserved for Phase 8 refactoring:

/*
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  author_staff_id uuid not null,
  type text not null check (type in ('activity', 'homework', 'event', 'notice', 'lesson_recap')),
  title text not null,
  summary text not null default '',
  body text not null,
  status text not null default 'pending_approval'
    check (status in ('draft', 'pending_approval', 'approved', 'changes_requested', 'archived')),
  approved_by uuid,
  approved_at timestamptz,
  due_date date,
  critical boolean not null default false,
  event_location text,
  permission_required boolean not null default false,
  attachment_paths text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, academic_year_id, class_id)
    references public.classes(school_id, academic_year_id, id) on delete restrict,
  foreign key (school_id, author_staff_id)
    references public.school_staff(school_id, id) on delete restrict
);

create table if not exists public.homework_progress (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  post_id uuid not null,
  family_id uuid not null,
  updated_by_user_id uuid not null,
  done boolean not null default false,
  request_id text unique,
  updated_at timestamptz not null default now(),
  unique (school_id, student_id, post_id)
);

create table if not exists public.notice_reads (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  post_id uuid not null,
  family_id uuid not null,
  read_by_user_id uuid not null,
  request_id text unique,
  read_at timestamptz not null default now(),
  unique (school_id, post_id, family_id)
);

create table if not exists public.family_notification_settings (
  family_id uuid primary key,
  school_id uuid not null,
  posts_enabled boolean not null default true,
  homework_enabled boolean not null default true,
  events_enabled boolean not null default true,
  attendance_enabled boolean not null default true,
  messages_enabled boolean not null default true,
  reminders_enabled boolean not null default true,
  hide_child_name_on_lock_screen boolean not null default false,
  quiet_hours_enabled boolean not null default true,
  quiet_hours_start text not null default '21:30',
  quiet_hours_end text not null default '07:00',
  updated_at timestamptz not null default now()
);

create table if not exists public.message_threads (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  subject text not null default '',
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (school_id, id)
);

create table if not exists public.thread_participants (
  school_id uuid not null,
  thread_id uuid not null,
  user_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (school_id, thread_id, user_id)
);

create table if not exists public.thread_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  thread_id uuid not null,
  sender_user_id uuid not null,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);
*/
