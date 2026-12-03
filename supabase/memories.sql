-- Memory Lane: private by default. Only the patient owner writes. A linked caregiver reads only with the explicit view_memories permission.
alter table public.caregiver_permissions drop constraint if exists caregiver_permissions_permission_check;
alter table public.caregiver_permissions add constraint caregiver_permissions_permission_check
  check (permission in ('view_profile','view_medications','manage_medications','log_doses','manage_profile','invite_caregivers','view_memories'));

create table if not exists public.patient_memories (
  id uuid primary key default gen_random_uuid(),
  patient_profile_id uuid not null references public.patient_profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  person_name text check (char_length(person_name) <= 80),
  relationship text check (char_length(relationship) <= 60),
  story text check (char_length(story) <= 1500),
  photo_path text,
  audio_path text,
  audio_seconds int check (audio_seconds is null or audio_seconds between 1 and 60),
  created_at timestamptz not null default now()
);
create index if not exists patient_memories_pid on public.patient_memories (patient_profile_id, created_at desc);
alter table public.patient_memories enable row level security;
drop policy if exists mem_sel on public.patient_memories;
drop policy if exists mem_ins on public.patient_memories;
drop policy if exists mem_upd on public.patient_memories;
drop policy if exists mem_del on public.patient_memories;
create policy mem_sel on public.patient_memories for select to authenticated using (public.can_access_patient(patient_profile_id, 'view_memories'));
create policy mem_ins on public.patient_memories for insert to authenticated with check (public.owns_patient(patient_profile_id));
create policy mem_upd on public.patient_memories for update to authenticated using (public.owns_patient(patient_profile_id)) with check (public.owns_patient(patient_profile_id));
create policy mem_del on public.patient_memories for delete to authenticated using (public.owns_patient(patient_profile_id));
revoke all on public.patient_memories from anon;
grant select, insert, update, delete on public.patient_memories to authenticated;

create or replace function public.memories_cap() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.patient_memories where patient_profile_id = new.patient_profile_id) >= 60 then
    raise exception 'memory limit reached';
  end if;
  return new;
end $$;
drop trigger if exists memories_cap_trg on public.patient_memories;
create trigger memories_cap_trg before insert on public.patient_memories for each row execute function public.memories_cap();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('memories', 'memories', false, 1572864, array['image/jpeg','audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/x-m4a'])
on conflict (id) do update set public = false, file_size_limit = 1572864, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists memories_sel on storage.objects;
drop policy if exists memories_ins on storage.objects;
drop policy if exists memories_del on storage.objects;
create policy memories_sel on storage.objects for select to authenticated using (bucket_id = 'memories' and public.can_access_patient(((storage.foldername(name))[1])::uuid, 'view_memories'));
create policy memories_ins on storage.objects for insert to authenticated with check (bucket_id = 'memories' and public.owns_patient(((storage.foldername(name))[1])::uuid));
create policy memories_del on storage.objects for delete to authenticated using (bucket_id = 'memories' and public.owns_patient(((storage.foldername(name))[1])::uuid));

create or replace function public.create_link_code(p_patient uuid default null, p_permissions text[] default array['view_profile','view_medications','manage_medications','log_doses']) returns text
language plpgsql security definer set search_path = public as $$
declare pid uuid; code text := ''; h bytea; i int; alpha text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; perms text[];
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  pid := coalesce(p_patient, (select id from public.patient_profiles where user_id = auth.uid()));
  if pid is null or not public.owns_patient(pid) then raise exception 'not allowed'; end if;
  perms := array(select distinct x from unnest(p_permissions) x where x in ('view_profile','view_medications','manage_medications','log_doses','manage_profile','view_memories'));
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
  foreach perm in array array['view_profile','view_medications','manage_medications','log_doses','manage_profile','invite_caregivers','view_memories'] loop
    insert into public.caregiver_permissions (link_id, permission, granted) values (lid, perm, perm = any (c.permissions));
  end loop;
  update public.patient_link_codes set used_at = now(), used_by = auth.uid() where code_hash = c.code_hash;
  return jsonb_build_object('ok', true, 'relationship_id', lid);
end $$;


revoke execute on function public.create_link_code(uuid, text[]), public.redeem_link_code(text) from public, anon;
grant execute on function public.create_link_code(uuid, text[]), public.redeem_link_code(text) to authenticated;
