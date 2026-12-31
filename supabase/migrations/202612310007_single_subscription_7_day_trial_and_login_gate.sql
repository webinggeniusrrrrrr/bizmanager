-- One BizManager subscription: ₦15,000 for 30 days, with a 7-day trial.
alter table public.business_subscriptions
  alter column plan_code set default 'business_plus',
  alter column status set default 'trialing';

alter table public.business_subscriptions
  drop constraint if exists business_subscriptions_plan_code_check;

update public.business_subscriptions
set plan_code = 'business_plus',
    status = case
      when status = 'active' and current_period_end is null then 'trialing'
      else status
    end,
    trial_started_at = case
      when status = 'active' and current_period_end is null then coalesce(trial_started_at, now())
      else trial_started_at
    end,
    trial_ends_at = case
      when status = 'active' and current_period_end is null then coalesce(trial_ends_at, now() + interval '7 days')
      else trial_ends_at
    end,
    updated_at = now()
where plan_code <> 'business_plus'
   or (status = 'active' and current_period_end is null);

alter table public.business_subscriptions
  add constraint business_subscriptions_plan_code_check
  check (plan_code = 'business_plus');

create or replace function private.initialize_business_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.business_subscriptions
    (business_id, plan_code, status, trial_started_at, trial_ends_at)
  values
    (new.id, 'business_plus', 'trialing', now(), now() + interval '7 days')
  on conflict (business_id) do nothing;
  return new;
end;
$$;

create or replace function public.apply_verified_subscription_payment(
  p_payment_id uuid,
  p_plan_code text,
  p_paid_at timestamptz default now()
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.subscription_payments%rowtype;
  v_start timestamptz;
begin
  if p_plan_code <> 'business_plus' then
    raise exception 'Invalid paid plan';
  end if;

  select * into v_payment
  from public.subscription_payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment record not found';
  end if;

  if v_payment.status = 'success' then
    return false;
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'Payment is not pending';
  end if;

  if v_payment.amount_kobo <> 1500000 then
    raise exception 'Payment amount does not match the subscription';
  end if;

  select greatest(now(), coalesce(current_period_end, now()))
    into v_start
  from public.business_subscriptions
  where id = v_payment.subscription_id
    and business_id = v_payment.business_id
  for update;

  if not found then
    raise exception 'Subscription record not found';
  end if;

  update public.subscription_payments
  set status = 'success',
      paid_at = coalesce(p_paid_at, now())
  where id = v_payment.id;

  update public.business_subscriptions
  set plan_code = 'business_plus',
      status = 'active',
      current_period_start = v_start,
      current_period_end = v_start + interval '30 days',
      updated_at = now()
  where id = v_payment.subscription_id
    and business_id = v_payment.business_id;

  return true;
end;
$$;

revoke all on function public.apply_verified_subscription_payment(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_verified_subscription_payment(uuid, text, timestamptz) to service_role;
