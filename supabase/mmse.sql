-- Record-only field for a cognitive test result done by a doctor or specialist. The app does not ask questions, calculate or interpret.
create table if not exists public.clinic_scores (
  id uuid primary key default gen_random_uuid(),
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  test_date date not null,
  score int not null check (score between 0 and 30),
  note text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists clinic_scores_patient_date on public.clinic_scores (patient_profile_id, test_date);
alter table public.clinic_scores enable row level security;
drop policy if exists clinic_scores_all on public.clinic_scores;
create policy clinic_scores_all on public.clinic_scores for all to authenticated
  using (public.owns_patient(patient_profile_id)) with check (public.owns_patient(patient_profile_id));
grant select, insert, update, delete on public.clinic_scores to authenticated;
grant all on public.clinic_scores to service_role;
notify pgrst, 'reload schema';
