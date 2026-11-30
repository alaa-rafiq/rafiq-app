-- Medication safety batch: recorded allergies and the side-effect diary.
-- Both belong to a patient profile and follow the same ownership rule as checkins.

create table if not exists public.patient_allergies (
  id uuid primary key default gen_random_uuid(),
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  substance text not null,
  note text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists patient_allergies_patient_idx on public.patient_allergies (patient_profile_id);

alter table public.patient_allergies enable row level security;

create policy pa_all on public.patient_allergies for all to authenticated
  using (public.owns_patient(patient_profile_id))
  with check (public.owns_patient(patient_profile_id));

create table if not exists public.side_effect_logs (
  id uuid primary key default gen_random_uuid(),
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  drug_id text,
  effect text not null,
  severity text not null check (severity in ('mild','moderate','severe')),
  occurred_on date not null default current_date,
  note text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists side_effect_logs_patient_idx on public.side_effect_logs (patient_profile_id, occurred_on desc);

alter table public.side_effect_logs enable row level security;

create policy sel_all on public.side_effect_logs for all to authenticated
  using (public.owns_patient(patient_profile_id))
  with check (public.owns_patient(patient_profile_id));

grant select, insert, update, delete on public.patient_allergies, public.side_effect_logs to authenticated;
