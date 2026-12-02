-- Medicine box photos: private bucket, one folder per patient profile.
alter table public.patient_medications add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('med-photos', 'med-photos', false, 524288, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists medphotos_sel on storage.objects;
drop policy if exists medphotos_ins on storage.objects;
drop policy if exists medphotos_del on storage.objects;
create policy medphotos_sel on storage.objects for select to authenticated
  using (bucket_id = 'med-photos' and public.owns_patient(((storage.foldername(name))[1])::uuid));
create policy medphotos_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'med-photos' and public.owns_patient(((storage.foldername(name))[1])::uuid));
create policy medphotos_del on storage.objects for delete to authenticated
  using (bucket_id = 'med-photos' and public.owns_patient(((storage.foldername(name))[1])::uuid));
