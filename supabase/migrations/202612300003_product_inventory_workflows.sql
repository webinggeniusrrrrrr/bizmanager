create or replace function public.create_product_with_stock(
  p_business_id uuid, p_name text, p_sku text, p_unit text,
  p_purchase_price numeric, p_selling_price numeric,
  p_stock_quantity numeric, p_low_stock_threshold numeric
)
returns uuid language plpgsql security invoker set search_path = public
as $$
declare v_product_id uuid;
begin
  if p_stock_quantity < 0 or p_purchase_price < 0 or p_selling_price < 0 or p_low_stock_threshold < 0 then
    raise exception 'Product values cannot be negative';
  end if;
  insert into public.products (business_id,name,sku,unit,purchase_price,selling_price,stock_quantity,low_stock_threshold)
  values (p_business_id,trim(p_name),nullif(trim(coalesce(p_sku,'')),''),coalesce(nullif(trim(p_unit),''),'unit'),p_purchase_price,p_selling_price,p_stock_quantity,p_low_stock_threshold)
  returning id into v_product_id;
  if p_stock_quantity > 0 then
    insert into public.stock_movements (business_id,product_id,movement_type,quantity_change,reference_type,note,recorded_by)
    values (p_business_id,v_product_id,'opening',p_stock_quantity,'product','Opening stock',auth.uid());
  end if;
  return v_product_id;
end;
$$;
create or replace function public.adjust_product_stock(
  p_business_id uuid,p_product_id uuid,p_quantity_change numeric,p_movement_type text,p_note text default null
)
returns numeric language plpgsql security invoker set search_path = public
as $$
declare v_stock numeric;
begin
  if p_quantity_change = 0 then raise exception 'Stock change must not be zero'; end if;
  if p_movement_type not in ('purchase','adjustment','damage','return') then raise exception 'Unsupported stock movement type'; end if;
  update public.products set stock_quantity=stock_quantity+p_quantity_change,updated_at=now()
   where id=p_product_id and business_id=p_business_id and is_active=true and stock_quantity+p_quantity_change>=0
   returning stock_quantity into v_stock;
  if not found then raise exception 'Product not found or stock cannot become negative'; end if;
  insert into public.stock_movements (business_id,product_id,movement_type,quantity_change,reference_type,note,recorded_by)
  values (p_business_id,p_product_id,p_movement_type,p_quantity_change,'manual',nullif(trim(coalesce(p_note,'')),''),auth.uid());
  return v_stock;
end;
$$;
revoke all on function public.create_product_with_stock(uuid,text,text,text,numeric,numeric,numeric,numeric) from public,anon;
revoke all on function public.adjust_product_stock(uuid,uuid,numeric,text,text) from public,anon;
grant execute on function public.create_product_with_stock(uuid,text,text,text,numeric,numeric,numeric,numeric) to authenticated;
grant execute on function public.adjust_product_stock(uuid,uuid,numeric,text,text) to authenticated;
