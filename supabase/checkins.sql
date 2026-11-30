-- Monthly caregiver check-in. A monitoring record answered by the caregiver. Not a diagnosis. Draft until a doctor reviews it.
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  checkin_date date not null default current_date,
  answers jsonb not null,
  notes text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists checkins_patient_date on public.checkins (patient_profile_id, checkin_date);
alter table public.checkins enable row level security;
drop policy if exists checkins_all on public.checkins;
create policy checkins_all on public.checkins for all to authenticated
  using (public.owns_patient(patient_profile_id)) with check (public.owns_patient(patient_profile_id));
grant select, insert, update, delete on public.checkins to authenticated;
grant all on public.checkins to service_role;
notify pgrst, 'reload schema';
