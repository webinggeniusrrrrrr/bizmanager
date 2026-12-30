-- Add the creator of each business as its initial owner atomically.
-- The trigger function lives in a non-exposed schema and is not callable as an API RPC.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.add_business_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.business_members (business_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (business_id, user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.add_business_owner_membership() from public, anon, authenticated;
drop trigger if exists add_business_owner_after_insert on public.businesses;
create trigger add_business_owner_after_insert
after insert on public.businesses
for each row execute function private.add_business_owner_membership();
