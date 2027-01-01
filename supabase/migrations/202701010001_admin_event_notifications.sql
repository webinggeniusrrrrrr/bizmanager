create table if not exists public.admin_notifications (
 id uuid primary key default gen_random_uuid(),
 event_key text not null unique,
 event_type text not null check (event_type in ('business_signup','subscription_renewed','subscription_expired','trial_expired')),
 title text not null,
 message text not null,
 business_id uuid references public.businesses(id) on delete set null,
 subscription_id uuid references public.business_subscriptions(id) on delete set null,
 created_at timestamptz not null default now(),
 read_at timestamptz
);

alter table public.admin_notifications enable row level security;
revoke all on public.admin_notifications from anon, authenticated;
grant all on public.admin_notifications to service_role;

create or replace function public.notify_admin_business_signup()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 insert into public.admin_notifications(event_key,event_type,title,message,business_id)
 values ('business_signup:'||new.id::text,'business_signup','New business registered',
 coalesce(new.name,'A new business')||' has joined BizManager.',new.id)
 on conflict (event_key) do nothing;
 return new;
end;
$$;

drop trigger if exists admin_notify_business_signup on public.businesses;
create trigger admin_notify_business_signup after insert on public.businesses
for each row execute function public.notify_admin_business_signup();

create or replace function public.notify_admin_subscription_renewal()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_name text;
begin
 if new.status='success' and old.status is distinct from 'success' then
  select name into v_name from public.businesses where id=new.business_id;
  insert into public.admin_notifications(event_key,event_type,title,message,business_id,subscription_id)
  values ('subscription_renewed:'||new.id::text,'subscription_renewed','Subscription renewed',
  coalesce(v_name,'A business')||' renewed its BizManager subscription.',new.business_id,new.subscription_id)
  on conflict (event_key) do nothing;
 end if;
 return new;
end;
$$;

drop trigger if exists admin_notify_subscription_renewal on public.subscription_payments;
create trigger admin_notify_subscription_renewal after update of status on public.subscription_payments
for each row execute function public.notify_admin_subscription_renewal();

create or replace function public.generate_admin_expiry_notifications()
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_count integer := 0; v_added integer := 0;
begin
 insert into public.admin_notifications(event_key,event_type,title,message,business_id,subscription_id)
 select 'subscription_expired:'||s.id::text,'subscription_expired','Subscription expired',
 coalesce(b.name,'A business')||' subscription has expired.',s.business_id,s.id
 from public.business_subscriptions s
 join public.businesses b on b.id=s.business_id
 where s.status in ('active','past_due') and s.current_period_end is not null and s.current_period_end<=now()
 on conflict (event_key) do nothing;
 get diagnostics v_added = row_count;
 v_count := v_count + v_added;

 insert into public.admin_notifications(event_key,event_type,title,message,business_id,subscription_id)
 select 'trial_expired:'||s.id::text,'trial_expired','Free trial expired',
 coalesce(b.name,'A business')||' free trial has expired.',s.business_id,s.id
 from public.business_subscriptions s
 join public.businesses b on b.id=s.business_id
 where s.status='trialing' and s.trial_ends_at is not null and s.trial_ends_at<=now()
 on conflict (event_key) do nothing;
 get diagnostics v_added = row_count;
 v_count := v_count + v_added;
 return v_count;
end;
$$;

revoke all on function public.generate_admin_expiry_notifications() from public, anon, authenticated;
grant execute on function public.generate_admin_expiry_notifications() to service_role;
