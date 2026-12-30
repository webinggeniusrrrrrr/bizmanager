create or replace function public.complete_sale(
  p_business_id uuid,p_items jsonb,p_payment_method text default 'cash',
  p_amount_paid numeric default null,p_discount numeric default 0,
  p_customer_id uuid default null,p_notes text default null
)
returns jsonb language plpgsql security definer set search_path=public,pg_temp
as $$
declare
  v_user_id uuid:=auth.uid(); v_sale_id uuid; v_receipt text;
  v_subtotal numeric(14,2):=0; v_total numeric(14,2); v_paid numeric(14,2);
  v_balance numeric(14,2); v_item jsonb; v_product public.products%rowtype;
  v_qty numeric(14,3); v_line_total numeric(14,2); v_count integer:=0;
begin
  if v_user_id is null or not public.has_business_role(p_business_id,array['owner','manager','cashier']) then raise exception 'You do not have permission to record sales'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Add at least one product to the sale'; end if;
  if p_payment_method not in ('cash','transfer','card','credit','other') then raise exception 'Unsupported payment method'; end if;
  if coalesce(p_discount,0)<0 then raise exception 'Discount cannot be negative'; end if;
  if p_customer_id is not null and not exists(select 1 from public.customers c where c.id=p_customer_id and c.business_id=p_business_id) then raise exception 'Customer does not belong to this business'; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if v_item->>'product_id' is null then raise exception 'Invalid product in sale'; end if;
    v_qty:=(v_item->>'quantity')::numeric;
    if v_qty<=0 then raise exception 'Quantity must be greater than zero'; end if;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid and business_id=p_business_id and is_active=true for update;
    if not found then raise exception 'A selected product is unavailable'; end if;
    if v_product.stock_quantity<v_qty then raise exception 'Insufficient stock for %',v_product.name; end if;
    v_subtotal:=v_subtotal+round(v_product.selling_price*v_qty,2); v_count:=v_count+1;
  end loop;
  if v_count>100 then raise exception 'A sale cannot contain more than 100 lines'; end if;
  if p_discount>v_subtotal then raise exception 'Discount cannot exceed subtotal'; end if;
  v_total:=v_subtotal-coalesce(p_discount,0);
  v_paid:=coalesce(p_amount_paid,case when p_payment_method='credit' then 0 else v_total end);
  if v_paid<0 or v_paid>v_total then raise exception 'Amount paid must be between zero and total'; end if;
  if p_payment_method<>'credit' and v_paid<>v_total then raise exception 'Use credit payment for an unpaid balance'; end if;
  if v_paid<v_total and p_customer_id is null then raise exception 'Select a customer for an unpaid balance'; end if;
  v_balance:=v_total-v_paid;
  v_receipt:='BM-'||to_char(now() at time zone 'Africa/Lagos','YYMMDD')||'-'||upper(substr(encode(extensions.gen_random_bytes(5),'hex'),1,8));
  insert into public.sales(business_id,customer_id,receipt_number,status,payment_method,subtotal,discount,total,amount_paid,notes,sold_by)
  values(p_business_id,p_customer_id,v_receipt,'completed',p_payment_method,v_subtotal,coalesce(p_discount,0),v_total,v_paid,nullif(trim(coalesce(p_notes,'')),''),v_user_id) returning id into v_sale_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty:=(v_item->>'quantity')::numeric;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid and business_id=p_business_id and is_active=true for update;
    v_line_total:=round(v_product.selling_price*v_qty,2);
    insert into public.sale_items(business_id,sale_id,product_id,item_name,quantity,unit_price,unit_cost,line_discount,line_total)
    values(p_business_id,v_sale_id,v_product.id,v_product.name,v_qty,v_product.selling_price,v_product.purchase_price,0,v_line_total);
    update public.products set stock_quantity=stock_quantity-v_qty,updated_at=now() where id=v_product.id and business_id=p_business_id;
    insert into public.stock_movements(business_id,product_id,movement_type,quantity_change,reference_type,reference_id,note,recorded_by)
    values(p_business_id,v_product.id,'sale',-v_qty,'sale',v_sale_id,'Sale '||v_receipt,v_user_id);
  end loop;
  if v_balance>0 then
    insert into public.customer_debts(business_id,customer_id,sale_id,original_amount,balance,status)
    values(p_business_id,p_customer_id,v_sale_id,v_balance,v_balance,case when v_paid>0 then 'partially_paid' else 'open' end);
  end if;
  return jsonb_build_object('sale_id',v_sale_id,'receipt_number',v_receipt,'subtotal',v_subtotal,'discount',coalesce(p_discount,0),'total',v_total,'amount_paid',v_paid,'balance',v_balance);
end;
$$;
revoke all on function public.complete_sale(uuid,jsonb,text,numeric,numeric,uuid,text) from public,anon;
grant execute on function public.complete_sale(uuid,jsonb,text,numeric,numeric,uuid,text) to authenticated;
