-- BizManager subscriptions: one subscription per business workspace.
create table if not exists public.business_subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  plan_code text not null default 'starter' check (plan_code in ('starter','professional','business_plus')),
  status text not null default 'active' check (status in ('trialing','active','past_due','expired','cancelled')),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  paystack_customer_code text,
  paystack_subscription_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  subscription_id uuid not null references public.business_subscriptions(id) on delete cascade,
  provider text not null default 'paystack' check (provider = 'paystack'),
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'pending' check (status in ('pending','success','failed')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists subscription_payments_business_created_idx on public.subscription_payments(business_id, created_at desc);
alter table public.business_subscriptions enable row level security;
alter table public.subscription_payments enable row level security;
drop policy if exists "Members can view business subscription" on public.business_subscriptions;
create policy "Members can view business subscription" on public.business_subscriptions
for select to authenticated
using (exists (select 1 from public.business_members bm where bm.business_id = business_subscriptions.business_id and bm.user_id = (select auth.uid())));
drop policy if exists "Owners can view subscription payments" on public.subscription_payments;
create policy "Owners can view subscription payments" on public.subscription_payments
for select to authenticated
using (exists (select 1 from public.business_members bm where bm.business_id = subscription_payments.business_id and bm.user_id = (select auth.uid()) and bm.role = 'owner'));
revoke insert, update, delete on public.business_subscriptions from anon, authenticated;
revoke insert, update, delete on public.subscription_payments from anon, authenticated;
grant select on public.business_subscriptions, public.subscription_payments to authenticated;
create or replace function private.initialize_business_subscription()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.business_subscriptions (business_id, plan_code, status)
  values (new.id, 'starter', 'active') on conflict (business_id) do nothing;
  return new;
end;
$$;
drop trigger if exists initialize_business_subscription_after_insert on public.businesses;
create trigger initialize_business_subscription_after_insert after insert on public.businesses
for each row execute function private.initialize_business_subscription();
insert into public.business_subscriptions (business_id, plan_code, status)
select b.id, 'starter', 'active' from public.businesses b
on conflict (business_id) do nothing;
