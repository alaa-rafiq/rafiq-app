-- Optional caregiver linking. Patient and caregiver accounts stay independent.
-- A patient can make a one-time code (valid 24 hours). A caregiver who enters it is linked at once.
-- The patient can change permissions or remove the link at any time.

create table if not exists public.caregiver_patient_links (
  id uuid primary key default gen_random_uuid(),
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  caregiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','revoked')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (patient_profile_id, caregiver_id)
);
create table if not exists public.caregiver_permissions (
  link_id uuid not null references public.caregiver_patient_links(id) on delete cascade,
  permission text not null check (permission in ('view_profile','view_medications','manage_medications','log_doses','manage_profile','invite_caregivers')),
  granted boolean not null default false,
  primary key (link_id, permission)
);
create table if not exists public.patient_link_codes (
  code_hash text primary key,
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  permissions text[] not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null
);
create table if not exists public.link_code_attempts (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists cpl_cg_idx on public.caregiver_patient_links (caregiver_id) where status = 'active';
alter table public.caregiver_patient_links enable row level security;
alter table public.caregiver_permissions enable row level security;
alter table public.patient_link_codes enable row level security;
alter table public.link_code_attempts enable row level security;

create or replace function public.can_access_patient(pid uuid, perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.patient_profiles p where p.id = pid and (p.user_id = auth.uid() or p.created_by = auth.uid()))
    or exists (select 1 from public.caregiver_patient_links l
      join public.caregiver_permissions cp on cp.link_id = l.id and cp.permission = perm and cp.granted
      where l.patient_profile_id = pid and l.caregiver_id = auth.uid() and l.status = 'active');
$$;

-- Links and permissions: readable by the patient owner and by the linked caregiver. Only the owner changes permissions.
drop policy if exists cpl_sel on public.caregiver_patient_links;
create policy cpl_sel on public.caregiver_patient_links for select to authenticated
  using (caregiver_id = auth.uid() or public.owns_patient(patient_profile_id));
drop policy if exists cperm_sel on public.caregiver_permissions;
create policy cperm_sel on public.caregiver_permissions for select to authenticated
  using (exists (select 1 from public.caregiver_patient_links l where l.id = link_id and (l.caregiver_id = auth.uid() or public.owns_patient(l.patient_profile_id))));
drop policy if exists cperm_upd on public.caregiver_permissions;
create policy cperm_upd on public.caregiver_permissions for update to authenticated
  using (exists (select 1 from public.caregiver_patient_links l where l.id = link_id and public.owns_patient(l.patient_profile_id)))
  with check (exists (select 1 from public.caregiver_patient_links l where l.id = link_id and public.owns_patient(l.patient_profile_id)));
revoke all on public.caregiver_patient_links, public.caregiver_permissions, public.patient_link_codes, public.link_code_attempts from anon, authenticated;
grant select on public.caregiver_patient_links, public.caregiver_permissions to authenticated;
grant update (granted) on public.caregiver_permissions to authenticated;

-- Replace the access rules of patient data: owner as before, linked caregiver by granted permission.
do $$
declare r record; t text;
begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public'
    and tablename in ('patient_profiles','patient_medications','medication_schedules','dose_logs','patient_allergies','side_effect_logs','checkins','clinic_scores') loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
  create policy pp_sel on public.patient_profiles for select to authenticated using (public.can_access_patient(id, 'view_profile'));
  create policy pp_upd on public.patient_profiles for update to authenticated using (public.can_access_patient(id, 'manage_profile')) with check (public.can_access_patient(id, 'manage_profile'));
  create policy pm_sel on public.patient_medications for select to authenticated using (public.can_access_patient(patient_profile_id, 'view_medications'));
  create policy pm_ins on public.patient_medications for insert to authenticated with check (public.can_access_patient(patient_profile_id, 'manage_medications'));
  create policy pm_upd on public.patient_medications for update to authenticated using (public.can_access_patient(patient_profile_id, 'manage_medications')) with check (public.can_access_patient(patient_profile_id, 'manage_medications'));
  create policy pm_del on public.patient_medications for delete to authenticated using (public.can_access_patient(patient_profile_id, 'manage_medications'));
  create policy ms_sel on public.medication_schedules for select to authenticated using (exists (select 1 from public.patient_medications m where m.id = patient_medication_id and public.can_access_patient(m.patient_profile_id, 'view_medications')));
  create policy ms_ins on public.medication_schedules for insert to authenticated with check (exists (select 1 from public.patient_medications m where m.id = patient_medication_id and public.can_access_patient(m.patient_profile_id, 'manage_medications')));
  create policy ms_upd on public.medication_schedules for update to authenticated using (exists (select 1 from public.patient_medications m where m.id = patient_medication_id and public.can_access_patient(m.patient_profile_id, 'manage_medications'))) with check (exists (select 1 from public.patient_medications m where m.id = patient_medication_id and public.can_access_patient(m.patient_profile_id, 'manage_medications')));
  create policy ms_del on public.medication_schedules for delete to authenticated using (exists (select 1 from public.patient_medications m where m.id = patient_medication_id and public.can_access_patient(m.patient_profile_id, 'manage_medications')));
  create policy dl_sel on public.dose_logs for select to authenticated using (public.can_access_patient(patient_profile_id, 'view_medications'));
  create policy dl_ins on public.dose_logs for insert to authenticated with check (public.can_access_patient(patient_profile_id, 'log_doses'));
  create policy dl_upd on public.dose_logs for update to authenticated using (public.can_access_patient(patient_profile_id, 'log_doses')) with check (public.can_access_patient(patient_profile_id, 'log_doses'));
  create policy dl_del on public.dose_logs for delete to authenticated using (public.owns_patient(patient_profile_id));
  foreach t in array array['patient_allergies','side_effect_logs','checkins','clinic_scores'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create policy %I on public.%I for select to authenticated using (public.can_access_patient(patient_profile_id, ''view_profile''))', t || '_sel', t);
      execute format('create policy %I on public.%I for insert to authenticated with check (public.can_access_patient(patient_profile_id, ''manage_profile''))', t || '_ins', t);
      execute format('create policy %I on public.%I for update to authenticated using (public.can_access_patient(patient_profile_id, ''manage_profile'')) with check (public.can_access_patient(patient_profile_id, ''manage_profile''))', t || '_upd', t);
      execute format('create policy %I on public.%I for delete to authenticated using (public.can_access_patient(patient_profile_id, ''manage_profile''))', t || '_del', t);
    end if;
  end loop;
end $$;

drop policy if exists medphotos_sel on storage.objects;
drop policy if exists medphotos_ins on storage.objects;
drop policy if exists medphotos_del on storage.objects;
create policy medphotos_sel on storage.objects for select to authenticated using (bucket_id = 'med-photos' and public.can_access_patient(((storage.foldername(name))[1])::uuid, 'view_medications'));
create policy medphotos_ins on storage.objects for insert to authenticated with check (bucket_id = 'med-photos' and public.can_access_patient(((storage.foldername(name))[1])::uuid, 'manage_medications'));
create policy medphotos_del on storage.objects for delete to authenticated using (bucket_id = 'med-photos' and public.can_access_patient(((storage.foldername(name))[1])::uuid, 'manage_medications'));

create or replace function public.list_my_links() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r text; res jsonb;
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  select role into r from public.profiles where id = auth.uid();
  if r = 'patient' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'relationship_id', l.id, 'status', l.status, 'patient_profile_id', l.patient_profile_id, 'patient_name', p.full_name,
      'caregiver_id', l.caregiver_id, 'caregiver_name', coalesce(cg.full_name, ''), 'owner', false,
      'permissions', (select coalesce(jsonb_object_agg(cp.permission, cp.granted), '{}'::jsonb) from public.caregiver_permissions cp where cp.link_id = l.id)
    ) order by l.created_at), '[]'::jsonb) into res
    from public.caregiver_patient_links l
    join public.patient_profiles p on p.id = l.patient_profile_id
    left join public.profiles cg on cg.id = l.caregiver_id
    where p.user_id = auth.uid() and l.status = 'active';
  else
    select coalesce(jsonb_agg(x order by x->>'created_at'), '[]'::jsonb) into res from (
      select jsonb_build_object('relationship_id', p.id, 'status', 'active', 'patient_profile_id', p.id, 'patient_name', p.full_name,
        'caregiver_id', auth.uid(), 'caregiver_name', '', 'owner', true, 'created_at', p.created_at,
        'permissions', jsonb_build_object('view_profile', true, 'view_medications', true, 'manage_medications', true, 'log_doses', true, 'manage_profile', true, 'invite_caregivers', false)) as x
      from public.patient_profiles p where p.created_by = auth.uid()
      union all
      select jsonb_build_object('relationship_id', l.id, 'status', 'active', 'patient_profile_id', l.patient_profile_id, 'patient_name', p.full_name,
        'caregiver_id', l.caregiver_id, 'caregiver_name', '', 'owner', false, 'created_at', l.created_at,
        'permissions', (select coalesce(jsonb_object_agg(cp.permission, cp.granted), '{}'::jsonb) from public.caregiver_permissions cp where cp.link_id = l.id))
      from public.caregiver_patient_links l join public.patient_profiles p on p.id = l.patient_profile_id
      where l.caregiver_id = auth.uid() and l.status = 'active'
    ) s;
  end if;
  return res;
end $$;

create or replace function public.create_link_code(p_patient uuid default null, p_permissions text[] default array['view_profile','view_medications','manage_medications','log_doses']) returns text
language plpgsql security definer set search_path = public as $$
declare pid uuid; code text := ''; h bytea; i int; alpha text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; perms text[];
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  pid := coalesce(p_patient, (select id from public.patient_profiles where user_id = auth.uid()));
  if pid is null or not public.owns_patient(pid) then raise exception 'not allowed'; end if;
  perms := array(select distinct x from unnest(p_permissions) x where x in ('view_profile','view_medications','manage_medications','log_doses','manage_profile'));
  if coalesce(array_length(perms, 1), 0) = 0 then raise exception 'no permissions'; end if;
  h := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  for i in 0..11 loop code := code || substr(alpha, (get_byte(h, i) % 31) + 1, 1); end loop;
  delete from public.patient_link_codes where patient_profile_id = pid and used_at is null;
  insert into public.patient_link_codes (code_hash, patient_profile_id, permissions, created_by, expires_at)
    values (encode(sha256(convert_to(code, 'UTF8')), 'hex'), pid, perms, auth.uid(), now() + interval '24 hours');
  return code;
end $$;

create or replace function public.redeem_link_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.patient_link_codes; norm text; lid uuid; perm text;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'caregiver') then
    return jsonb_build_object('ok', false, 'error', 'caregiver_only');
  end if;
  if (select count(*) from public.link_code_attempts where user_id = auth.uid() and at > now() - interval '15 minutes') >= 8 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  norm := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  select * into c from public.patient_link_codes where code_hash = encode(sha256(convert_to(norm, 'UTF8')), 'hex') and used_at is null and expires_at > now() for update;
  if not found then
    insert into public.link_code_attempts (user_id) values (auth.uid());
    return jsonb_build_object('ok', false, 'error', 'invalid_or_expired_code');
  end if;
  if public.owns_patient(c.patient_profile_id) or exists (select 1 from public.caregiver_patient_links where patient_profile_id = c.patient_profile_id and caregiver_id = auth.uid() and status = 'active') then
    return jsonb_build_object('ok', false, 'error', 'already_linked');
  end if;
  insert into public.caregiver_patient_links (patient_profile_id, caregiver_id) values (c.patient_profile_id, auth.uid())
    on conflict (patient_profile_id, caregiver_id) do update set status = 'active', revoked_at = null, created_at = now()
    returning id into lid;
  delete from public.caregiver_permissions where link_id = lid;
  foreach perm in array array['view_profile','view_medications','manage_medications','log_doses','manage_profile','invite_caregivers'] loop
    insert into public.caregiver_permissions (link_id, permission, granted) values (lid, perm, perm = any (c.permissions));
  end loop;
  update public.patient_link_codes set used_at = now(), used_by = auth.uid() where code_hash = c.code_hash;
  return jsonb_build_object('ok', true, 'relationship_id', lid);
end $$;

create or replace function public.revoke_link(p_rel uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.caregiver_patient_links;
begin
  select * into l from public.caregiver_patient_links where id = p_rel;
  if not found then raise exception 'not found'; end if;
  if l.caregiver_id <> auth.uid() and not public.owns_patient(l.patient_profile_id) then raise exception 'not allowed'; end if;
  update public.caregiver_patient_links set status = 'revoked', revoked_at = now() where id = p_rel;
end $$;

revoke execute on function public.can_access_patient(uuid, text), public.create_link_code(uuid, text[]), public.redeem_link_code(text), public.revoke_link(uuid) from public, anon;
grant execute on function public.can_access_patient(uuid, text), public.create_link_code(uuid, text[]), public.redeem_link_code(text), public.revoke_link(uuid), public.list_my_links() to authenticated;
