-- Classio Parent Mobile App — Supabase Schema, Views, RLS & RPC Stubs (Rev C, Section 7.1)
-- Run this in your Supabase SQL editor when connecting a real project.

create extension if not exists pgcrypto;

-- 1. Core tables (minimal parent-facing subset)
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create table if not exists public.guardians (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id),
  full_name text not null,
  phone text,
  email text,
  disabled boolean not null default false,
  consent_photos boolean not null default false,
  consent_recorded_at timestamptz
);

create table if not exists public.revoked_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revoked_after timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  class_id uuid not null,
  class_name text not null,
  full_name text not null,
  roll_number text not null
);

create table if not exists public.guardian_students (
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  primary key (guardian_id, student_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  class_id uuid not null,
  type text not null check (type in ('activity', 'homework', 'event', 'notice', 'lesson_recap')),
  title text not null,
  summary text not null default '',
  body text not null,
  teacher_name text not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'archived')),
  approved_at timestamptz,
  due_date date,
  critical boolean not null default false,
  event_location text,
  permission_required boolean not null default false,
  attachment_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.homework_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  homework_id uuid not null references public.posts(id) on delete cascade,
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  done boolean not null default false,
  request_id text unique,
  updated_at timestamptz not null default now(),
  unique (student_id, homework_id)
);

create table if not exists public.notice_reads (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.posts(id) on delete cascade,
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  request_id text unique,
  read_at timestamptz not null default now(),
  unique (notice_id, guardian_id)
);

create table if not exists public.notification_settings (
  guardian_id uuid primary key references public.guardians(id) on delete cascade,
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

create table if not exists public.guardian_devices (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  push_token text not null,
  device_name text not null,
  platform text not null,
  last_active timestamptz not null default now()
);

-- 2. Helper: check active guardian & non-revoked session
create or replace function public.current_guardian_id()
returns uuid
language sql
stable
security definer
as $$
  select g.id
  from public.guardians g
  left join public.revoked_sessions rs on rs.user_id = auth.uid()
  where g.user_id = auth.uid()
    and g.disabled = false
    and (rs.revoked_after is null or (auth.jwt()->>'iat')::bigint > extract(epoch from rs.revoked_after))
  limit 1;
$$;

-- 3. Enable Row-Level Security on all parent-facing tables
alter table public.guardians enable row level security;
alter table public.students enable row level security;
alter table public.posts enable row level security;
alter table public.homework_progress enable row level security;
alter table public.notice_reads enable row level security;
alter table public.notification_settings enable row level security;
alter table public.guardian_devices enable row level security;

create policy "Guardian reads own profile" on public.guardians
  for select using (id = public.current_guardian_id());

create policy "Guardian reads linked students only" on public.students
  for select using (
    exists (
      select 1 from public.guardian_students gs
      where gs.guardian_id = public.current_guardian_id()
        and gs.student_id = students.id
    )
  );

create policy "Guardian reads approved posts for linked child class" on public.posts
  for select using (
    status = 'approved'
    and exists (
      select 1 from public.guardian_students gs
      join public.students s on s.id = gs.student_id
      where gs.guardian_id = public.current_guardian_id()
        and s.class_id = posts.class_id
    )
  );

create policy "Guardian upserts own child homework progress" on public.homework_progress
  for all using (
    exists (
      select 1 from public.guardian_students gs
      where gs.guardian_id = public.current_guardian_id()
        and gs.student_id = homework_progress.student_id
    )
  )
  with check (
    exists (
      select 1 from public.guardian_students gs
      where gs.guardian_id = public.current_guardian_id()
        and gs.student_id = homework_progress.student_id
    )
  );

create policy "Guardian manages own notice reads" on public.notice_reads
  for all using (guardian_id = public.current_guardian_id())
  with check (guardian_id = public.current_guardian_id());

create policy "Guardian manages own notification settings" on public.notification_settings
  for all using (guardian_id = public.current_guardian_id())
  with check (guardian_id = public.current_guardian_id());

create policy "Guardian manages own devices" on public.guardian_devices
  for all using (guardian_id = public.current_guardian_id())
  with check (guardian_id = public.current_guardian_id());
