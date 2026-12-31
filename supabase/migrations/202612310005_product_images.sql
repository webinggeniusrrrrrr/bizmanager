alter table public.products add column if not exists image_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "business managers upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
);

create policy "business managers update product images"
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
)
with check (
  bucket_id = 'product-images'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
);

create policy "business managers delete product images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner','manager'])
);
