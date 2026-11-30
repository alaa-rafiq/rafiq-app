-- RAFIQ backend schema (Supabase / Postgres). Drug library stays a static bundle in the app.
-- Model: every person has their own account. A patient account owns one patient profile.
-- A caregiver account owns the patient profiles it creates. No sharing between accounts.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null check (role in ('patient','caregiver')),
  created_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  language text not null default 'ar' check (language in ('ar','en')),
  text_size text not null default 'large' check (text_size in ('large','xl')),
  high_contrast boolean not null default false
);

create table public.caregiver_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text
);

create table public.patient_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  full_name text not null default '',
  date_of_birth date,
  created_at timestamptz not null default now()
);

create table public.patient_medications (
  id uuid primary key default gen_random_uuid(),
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  drug_id text not null,
  formulation_id text,
  prescribed_dose text,
  instructions text,
  prescriber text,
  start_date date,
  end_date date,
  status text not null default 'active',
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.medication_schedules (
  id uuid primary key default gen_random_uuid(),
  patient_medication_id uuid not null references public.patient_medications(id) on delete cascade,
  time_of_day time not null,
  days_of_week int[] not null default '{0,1,2,3,4,5,6}'
);

create table public.dose_logs (
  id uuid primary key default gen_random_uuid(),
  patient_medication_id uuid not null references public.patient_medications(id) on delete cascade,
  schedule_id uuid not null references public.medication_schedules(id) on delete cascade,
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  scheduled_for timestamptz not null,
  status text not null check (status in ('taken','missed','skipped')),
  logged_by uuid references auth.users(id) on delete set null,
  logged_at timestamptz not null default now(),
  unique (schedule_id, scheduled_for)
);

create index on public.patient_profiles (created_by);
create index on public.patient_medications (patient_profile_id);
create index on public.medication_schedules (patient_medication_id);
create index on public.dose_logs (patient_profile_id, scheduled_for);

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.caregiver_profiles enable row level security;
alter table public.patient_profiles enable row level security;
alter table public.patient_medications enable row level security;
alter table public.medication_schedules enable row level security;
alter table public.dose_logs enable row level security;

-- True when the signed-in user owns this patient profile (is the patient, or created it as a caregiver).
create or replace function public.owns_patient(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.patient_profiles p
    where p.id = pid and (p.user_id = auth.uid() or p.created_by = auth.uid())
  );
$$;

create policy profiles_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_upd on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));
create policy prefs_own on public.user_preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cg_own on public.caregiver_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy pp_sel on public.patient_profiles for select to authenticated using (user_id = auth.uid() or created_by = auth.uid());
create policy pp_upd on public.patient_profiles for update to authenticated using (user_id = auth.uid() or created_by = auth.uid()) with check (user_id = auth.uid() or created_by = auth.uid());
create policy pm_all on public.patient_medications for all to authenticated using (public.owns_patient(patient_profile_id)) with check (public.owns_patient(patient_profile_id));
create policy ms_all on public.medication_schedules for all to authenticated
  using (exists (select 1 from public.patient_medications m where m.id = patient_medication_id and public.owns_patient(m.patient_profile_id)))
  with check (exists (select 1 from public.patient_medications m where m.id = patient_medication_id and public.owns_patient(m.patient_profile_id)));
create policy dl_all on public.dose_logs for all to authenticated using (public.owns_patient(patient_profile_id)) with check (public.owns_patient(patient_profile_id));

revoke all on all tables in schema public from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.user_preferences, public.caregiver_profiles to authenticated;
grant select, update on public.patient_profiles to authenticated;
grant select, insert, update, delete on public.patient_medications, public.medication_schedules, public.dose_logs to authenticated;

-- New account: create profile, preferences and the role-specific rows from signup metadata.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text; n text;
begin
  r := case when new.raw_user_meta_data->>'role' = 'caregiver' then 'caregiver' else 'patient' end;
  n := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), '');
  insert into public.profiles (id, full_name, role) values (new.id, n, r);
  insert into public.user_preferences (user_id) values (new.id);
  if r = 'caregiver' then
    insert into public.caregiver_profiles (user_id) values (new.id);
  else
    insert into public.patient_profiles (user_id, created_by, full_name) values (new.id, new.id, n);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.create_patient_for_caregiver(p_name text, p_dob date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'caregiver') then
    raise exception 'caregiver only';
  end if;
  insert into public.patient_profiles (created_by, full_name, date_of_birth)
    values (auth.uid(), trim(p_name), p_dob) returning id into pid;
  return pid;
end $$;

create or replace function public.log_dose(p_schedule uuid, p_scheduled_for timestamptz, p_status text) returns text
language plpgsql security invoker set search_path = public as $$
declare med public.patient_medications; sch public.medication_schedules;
begin
  select * into sch from public.medication_schedules where id = p_schedule;
  if not found then raise exception 'schedule not found'; end if;
  select * into med from public.patient_medications where id = sch.patient_medication_id;
  insert into public.dose_logs (patient_medication_id, schedule_id, patient_profile_id, scheduled_for, status, logged_by)
    values (med.id, sch.id, med.patient_profile_id, p_scheduled_for, p_status, auth.uid())
  on conflict (schedule_id, scheduled_for)
    do update set status = excluded.status, logged_by = auth.uid(), logged_at = now();
  return 'ok';
end $$;

-- Keeps the existing screens working: one "link" row per patient profile the user owns, all permissions on.
create or replace function public.list_my_links() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'relationship_id', p.id,
    'status', 'active',
    'patient_profile_id', p.id,
    'patient_name', p.full_name,
    'caregiver_id', auth.uid(),
    'caregiver_name', '',
    'permissions', jsonb_build_object(
      'view_profile', true, 'view_medications', true, 'manage_medications', true,
      'log_doses', true, 'manage_profile', true, 'invite_caregivers', false)
  ) order by p.created_at), '[]'::jsonb)
  from public.patient_profiles p
  where auth.uid() is not null and (p.user_id = auth.uid() or p.created_by = auth.uid());
$$;

-- Delete the signed-in account and everything it owns (cascades).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.owns_patient(uuid), public.create_patient_for_caregiver(text, date),
  public.log_dose(uuid, timestamptz, text), public.list_my_links(), public.delete_my_account() to authenticated;

-- Refill tracker (added later): what the caregiver entered about the supply on hand.
alter table public.patient_medications add column if not exists supply_count integer, add column if not exists supply_set_at timestamptz, add column if not exists units_per_dose integer not null default 1;

-- Monthly caregiver check-in (monitoring record, not a diagnosis). See supabase/checkins.sql
