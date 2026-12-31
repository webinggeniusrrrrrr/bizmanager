create sequence if not exists public.invoice_number_seq;

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  invoice_number text not null unique default ('INV-' || lpad(nextval('public.invoice_number_seq')::text, 7, '0')),
  customer_name text not null,
  customer_email text,
  customer_phone text,
  customer_address text,
  issue_date date not null default current_date,
  due_date date,
  status text not null default 'draft' check (status in ('draft','sent','partially_paid','paid','overdue')),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0 and amount_paid <= total),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_discount_within_subtotal check (discount <= subtotal)
);

create index if not exists invoices_business_created_idx on public.invoices (business_id, created_at desc);
create index if not exists invoices_business_status_idx on public.invoices (business_id, status);

alter table public.invoices enable row level security;

grant select, insert, update on public.invoices to authenticated;
grant usage, select on sequence public.invoice_number_seq to authenticated;

create policy "business members view invoices"
on public.invoices for select to authenticated
using (public.has_business_role(business_id, array['owner','manager','cashier']));

create policy "business staff create invoices"
on public.invoices for insert to authenticated
with check (
  public.has_business_role(business_id, array['owner','manager','cashier'])
  and (created_by is null or created_by = (select auth.uid()))
);

create policy "business staff update invoices"
on public.invoices for update to authenticated
using (public.has_business_role(business_id, array['owner','manager','cashier']))
with check (public.has_business_role(business_id, array['owner','manager','cashier']));
