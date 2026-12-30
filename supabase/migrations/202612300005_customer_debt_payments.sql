-- Atomic, role-checked debt repayment. The row lock prevents concurrent overpayments.
create or replace function private.record_debt_payment(
 p_business_id uuid,p_debt_id uuid,p_amount numeric,
 p_payment_method text default 'cash',p_note text default null
) returns uuid
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
 v_user_id uuid := auth.uid();
 v_debt public.customer_debts%rowtype;
 v_payment_id uuid;
 v_new_balance numeric(14,2);
begin
 if v_user_id is null then raise exception 'Authentication required'; end if;
 if not public.has_business_role(p_business_id,array['owner','manager','cashier']) then raise exception 'You do not have permission to record payments for this business'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'Payment amount must be greater than zero'; end if;
 if p_payment_method not in ('cash','transfer','card','other') then raise exception 'Invalid payment method'; end if;
 select * into v_debt from public.customer_debts where id=p_debt_id and business_id=p_business_id for update;
 if not found then raise exception 'Debt record not found'; end if;
 if v_debt.status in ('paid','cancelled') or v_debt.balance<=0 then raise exception 'This debt is already closed'; end if;
 if p_amount>v_debt.balance then raise exception 'Payment cannot exceed the outstanding balance'; end if;
 v_new_balance:=round(v_debt.balance-p_amount,2);
 insert into public.debt_payments(business_id,debt_id,amount,payment_method,note,received_by)
 values(p_business_id,p_debt_id,p_amount,p_payment_method,nullif(trim(p_note),''),v_user_id)
 returning id into v_payment_id;
 update public.customer_debts set balance=v_new_balance,status=case when v_new_balance=0 then 'paid' else 'partially_paid' end
 where id=p_debt_id and business_id=p_business_id;
 return v_payment_id;
end; $$;
revoke all on function private.record_debt_payment(uuid,uuid,numeric,text,text) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.record_debt_payment(uuid,uuid,numeric,text,text) to authenticated;
create or replace function public.record_debt_payment(
 p_business_id uuid,p_debt_id uuid,p_amount numeric,
 p_payment_method text default 'cash',p_note text default null
) returns uuid language sql security invoker
set search_path=pg_catalog,public
as $$ select private.record_debt_payment(p_business_id,p_debt_id,p_amount,p_payment_method,p_note); $$;
revoke all on function public.record_debt_payment(uuid,uuid,numeric,text,text) from public,anon;
grant execute on function public.record_debt_payment(uuid,uuid,numeric,text,text) to authenticated;
