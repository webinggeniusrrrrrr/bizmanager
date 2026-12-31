create table if not exists public.payment_slips (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 slip_code text not null unique,
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items)>0),
 subtotal numeric(14,2) not null check(subtotal>=0),
 total numeric(14,2) not null check(total>=0),
 status text not null default 'pending' check(status in ('pending','paid','cancelled','expired')),
 created_by uuid not null references auth.users(id),
 paid_by uuid references auth.users(id),
 sale_id uuid references public.sales(id),
 created_at timestamptz not null default now(),
 paid_at timestamptz,
 expires_at timestamptz not null default (now()+interval '24 hours')
);
create index if not exists payment_slips_business_status_idx on public.payment_slips(business_id,status,created_at desc);
alter table public.payment_slips enable row level security;
grant select on public.payment_slips to authenticated;
drop policy if exists "business staff view payment slips" on public.payment_slips;
create policy "business staff view payment slips" on public.payment_slips for select to authenticated using(public.has_business_role(business_id,array['owner','manager','cashier']));
create or replace function public.create_payment_slip(p_business_id uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_user uuid:=auth.uid(); v_item jsonb; v_product public.products%rowtype; v_qty numeric(14,3); v_sub numeric(14,2):=0; v_lines jsonb:='[]'::jsonb; v_code text; v_id uuid;
begin
 if v_user is null or not public.has_business_role(p_business_id,array['owner','manager','cashier']) then raise exception 'You do not have permission to create payment slips'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>100 then raise exception 'Add between 1 and 100 products'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_qty:=(v_item->>'quantity')::numeric;
  if v_qty<=0 then raise exception 'Quantity must be greater than zero'; end if;
  select * into v_product from public.products where id=(v_item->>'product_id')::uuid and business_id=p_business_id and is_active=true;
  if not found then raise exception 'A selected product is unavailable'; end if;
  if v_product.stock_quantity<v_qty then raise exception 'Insufficient stock for %',v_product.name; end if;
  v_sub:=v_sub+round(v_product.selling_price*v_qty,2);
  v_lines:=v_lines||jsonb_build_array(jsonb_build_object('product_id',v_product.id,'name',v_product.name,'sku',v_product.sku,'quantity',v_qty,'unit_price',v_product.selling_price,'line_total',round(v_product.selling_price*v_qty,2)));
 end loop;
 v_code:='BMS-'||upper(substr(encode(extensions.gen_random_bytes(10),'hex'),1,16));
 insert into public.payment_slips(business_id,slip_code,items,subtotal,total,created_by) values(p_business_id,v_code,v_lines,v_sub,v_sub,v_user) returning id into v_id;
 return jsonb_build_object('id',v_id,'slip_code',v_code,'items',v_lines,'subtotal',v_sub,'total',v_sub,'status','pending');
end; $function$;
revoke all on function public.create_payment_slip(uuid,jsonb) from public,anon;
grant execute on function public.create_payment_slip(uuid,jsonb) to authenticated;
create or replace function public.pay_payment_slip(p_business_id uuid,p_slip_code text,p_payment_method text default 'cash')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_slip public.payment_slips%rowtype; v_sale jsonb; v_items jsonb;
begin
 if auth.uid() is null or not public.has_business_role(p_business_id,array['owner','manager','cashier']) then raise exception 'You do not have permission to process payments'; end if;
 if p_payment_method not in ('cash','transfer','card','other') then raise exception 'Unsupported payment method'; end if;
 select * into v_slip from public.payment_slips where business_id=p_business_id and slip_code=upper(trim(p_slip_code)) for update;
 if not found then raise exception 'Payment slip not found'; end if;
 if v_slip.status<>'pending' then raise exception 'This payment slip has already been processed or cancelled'; end if;
 if v_slip.expires_at<now() then update public.payment_slips set status='expired' where id=v_slip.id; raise exception 'This payment slip has expired'; end if;
 v_items:=(select jsonb_agg(jsonb_build_object('product_id',x->>'product_id','quantity',(x->>'quantity')::numeric)) from jsonb_array_elements(v_slip.items) x);
 v_sale:=public.complete_sale(p_business_id,v_items,p_payment_method,null,0,null,'Payment slip '||v_slip.slip_code);
 if (v_sale->>'total')::numeric<>v_slip.total then raise exception 'Product prices changed. Recreate this payment slip before collecting payment.'; end if;
 update public.payment_slips set status='paid',paid_by=auth.uid(),sale_id=(v_sale->>'sale_id')::uuid,paid_at=now() where id=v_slip.id;
 return v_sale||jsonb_build_object('slip_code',v_slip.slip_code,'slip_id',v_slip.id);
end; $function$;
revoke all on function public.pay_payment_slip(uuid,text,text) from public,anon;
grant execute on function public.pay_payment_slip(uuid,text,text) to authenticated;
