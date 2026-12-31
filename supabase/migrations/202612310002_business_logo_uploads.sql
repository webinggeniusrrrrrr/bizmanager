-- Publicly readable business logos; only business owners/managers may manage their own files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('business-logos', 'business-logos', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "business managers upload their logo"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'business-logos'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
);

create policy "business managers update their logo"
on storage.objects for update to authenticated
using (
  bucket_id = 'business-logos'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
)
with check (
  bucket_id = 'business-logos'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
);

create policy "business managers delete their logo"
on storage.objects for delete to authenticated
using (
  bucket_id = 'business-logos'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
);
