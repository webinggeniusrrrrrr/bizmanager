create table if not exists public.business_activity_logs (
 id uuid primary key default extensions.gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 actor_id uuid,
 action text not null,
 entity_type text not null,
 entity_id uuid,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists business_activity_logs_business_created_idx on public.business_activity_logs(business_id,created_at desc);
alter table public.business_activity_logs enable row level security;
drop policy if exists "Owners and managers can view business activity" on public.business_activity_logs;
create policy "Owners and managers can view business activity" on public.business_activity_logs for select to authenticated using (public.has_business_role(business_id,array['owner','manager']));
revoke all on public.business_activity_logs from anon, authenticated;
grant select on public.business_activity_logs to authenticated;
create or replace function public.capture_business_activity()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_row jsonb; v_old jsonb; v_business_id uuid; v_entity_id uuid; v_action text;
begin
 if tg_op='DELETE' then v_row:=to_jsonb(old); v_old:=v_row; else v_row:=to_jsonb(new); if tg_op='UPDATE' then v_old:=to_jsonb(old); end if; end if;
 v_business_id:=(v_row->>'business_id')::uuid;
 if v_business_id is null then if tg_op='DELETE' then return old; else return new; end if; end if;
 v_entity_id:=nullif(v_row->>'id','')::uuid; v_action:=lower(tg_op)||'_'||tg_table_name;
 insert into public.business_activity_logs(business_id,actor_id,action,entity_type,entity_id,details)
 values(v_business_id,auth.uid(),v_action,tg_table_name,v_entity_id,jsonb_build_object('new',case when tg_op='DELETE' then null else v_row end,'old',case when tg_op='INSERT' then null else v_old end));
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function public.capture_business_activity() from public,anon,authenticated;
drop trigger if exists activity_products on public.products;
create trigger activity_products after insert or update or delete on public.products for each row execute function public.capture_business_activity();
drop trigger if exists activity_sales on public.sales;
create trigger activity_sales after insert or update or delete on public.sales for each row execute function public.capture_business_activity();
drop trigger if exists activity_expenses on public.expenses;
create trigger activity_expenses after insert or update or delete on public.expenses for each row execute function public.capture_business_activity();
drop trigger if exists activity_business_members on public.business_members;
create trigger activity_business_members after insert or update or delete on public.business_members for each row execute function public.capture_business_activity();
