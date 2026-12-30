-- BizManager initial multi-tenant schema (Supabase/PostgreSQL)
-- Apply through Supabase SQL editor or migration tooling after reviewing the target project.

create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  category text not null default 'general',
  currency_code text not null default 'NGN' check (currency_code ~ '^[A-Z]{3}$'),
  timezone text not null default 'Africa/Lagos',
  phone text,
  email text,
  address text,
  logo_url text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','manager','cashier','staff')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (business_id, name),
  unique (id, business_id)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid,
  name text not null check (length(trim(name)) between 1 and 160),
  sku text,
  description text,
  unit text not null default 'unit',
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(14,2) not null default 0 check (selling_price >= 0),
  stock_quantity numeric(14,3) not null default 0 check (stock_quantity >= 0),
  low_stock_threshold numeric(14,3) not null default 0 check (low_stock_threshold >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (category_id, business_id) references public.product_categories(id, business_id) on delete set null
);
create unique index if not exists products_business_sku_unique
  on public.products (business_id, sku) where sku is not null;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  unique (id, business_id)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid,
  receipt_number text not null,
  status text not null default 'completed' check (status in ('draft','completed','voided','refunded')),
  payment_method text not null default 'cash' check (payment_method in ('cash','transfer','card','credit','other')),
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  notes text,
  sold_by uuid references auth.users(id) on delete set null,
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (business_id, receipt_number),
  unique (id, business_id),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete set null
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id uuid not null,
  product_id uuid,
  item_name text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  line_discount numeric(14,2) not null default 0 check (line_discount >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  foreign key (sale_id, business_id) references public.sales(id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products(id, business_id) on delete set null
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null default 'cash' check (payment_method in ('cash','transfer','card','other')),
  expense_date date not null default current_date,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null,
  movement_type text not null check (movement_type in ('opening','purchase','sale','return','adjustment','damage')),
  quantity_change numeric(14,3) not null check (quantity_change <> 0),
  reference_type text,
  reference_id uuid,
  note text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (product_id, business_id) references public.products(id, business_id) on delete cascade
);

create table if not exists public.customer_debts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  sale_id uuid,
  original_amount numeric(14,2) not null check (original_amount > 0),
  balance numeric(14,2) not null check (balance >= 0),
  due_date date,
  status text not null default 'open' check (status in ('open','partially_paid','paid','cancelled')),
  created_at timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete cascade,
  foreign key (sale_id, business_id) references public.sales(id, business_id) on delete set null
);

create table if not exists public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  debt_id uuid not null references public.customer_debts(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null default 'cash' check (payment_method in ('cash','transfer','card','other')),
  note text,
  received_by uuid references auth.users(id) on delete set null,
  paid_at timestamptz not null default now()
);

create index if not exists products_business_name_idx on public.products(business_id, name);
create index if not exists sales_business_sold_at_idx on public.sales(business_id, sold_at desc);
create index if not exists expenses_business_date_idx on public.expenses(business_id, expense_date desc);
create index if not exists customers_business_name_idx on public.customers(business_id, name);
create index if not exists stock_movements_product_date_idx on public.stock_movements(product_id, created_at desc);
create index if not exists debts_business_status_idx on public.customer_debts(business_id, status);

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = target_business_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_business_role(target_business_id uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = target_business_id
      and m.user_id = auth.uid()
      and m.role = any(allowed_roles)
  );
$$;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.expenses enable row level security;
alter table public.stock_movements enable row level security;
alter table public.customer_debts enable row level security;
alter table public.debt_payments enable row level security;

create policy "members can read businesses" on public.businesses
  for select using (public.is_business_member(id));
create policy "authenticated users can create businesses" on public.businesses
  for insert to authenticated with check (created_by = auth.uid());
create policy "owners and managers can update businesses" on public.businesses
  for update using (public.has_business_role(id, array['owner','manager']))
  with check (public.has_business_role(id, array['owner','manager']));

create policy "members can read memberships" on public.business_members
  for select using (public.is_business_member(business_id));
create policy "owners can add memberships" on public.business_members
  for insert to authenticated with check (
    public.has_business_role(business_id, array['owner'])
    or (user_id = auth.uid() and role = 'owner' and exists (
      select 1 from public.businesses b where b.id = business_id and b.created_by = auth.uid()
    ))
  );
create policy "owners can update memberships" on public.business_members
  for update using (public.has_business_role(business_id, array['owner']))
  with check (public.has_business_role(business_id, array['owner']));
create policy "owners can remove memberships" on public.business_members
  for delete using (public.has_business_role(business_id, array['owner']));

-- Shared read access for business members; writes are limited to owners/managers/cashiers.
create policy "members read product categories" on public.product_categories for select using (public.is_business_member(business_id));
create policy "managers maintain product categories" on public.product_categories for all using (public.has_business_role(business_id, array['owner','manager'])) with check (public.has_business_role(business_id, array['owner','manager']));

create policy "members read products" on public.products for select using (public.is_business_member(business_id));
create policy "managers maintain products" on public.products for all using (public.has_business_role(business_id, array['owner','manager'])) with check (public.has_business_role(business_id, array['owner','manager']));

create policy "members read customers" on public.customers for select using (public.is_business_member(business_id));
create policy "staff maintain customers" on public.customers for all using (public.has_business_role(business_id, array['owner','manager','cashier'])) with check (public.has_business_role(business_id, array['owner','manager','cashier']));

create policy "members read sales" on public.sales for select using (public.is_business_member(business_id));
create policy "cashiers create sales" on public.sales for insert to authenticated with check (public.has_business_role(business_id, array['owner','manager','cashier']) and (sold_by is null or sold_by = auth.uid()));
create policy "managers update sales" on public.sales for update using (public.has_business_role(business_id, array['owner','manager'])) with check (public.has_business_role(business_id, array['owner','manager']));

create policy "members read sale items" on public.sale_items for select using (public.is_business_member(business_id));
create policy "cashiers create sale items" on public.sale_items for insert to authenticated with check (public.has_business_role(business_id, array['owner','manager','cashier']));
create policy "managers update sale items" on public.sale_items for update using (public.has_business_role(business_id, array['owner','manager'])) with check (public.has_business_role(business_id, array['owner','manager']));

create policy "members read expenses" on public.expenses for select using (public.has_business_role(business_id, array['owner','manager']));
create policy "managers record expenses" on public.expenses for insert to authenticated with check (public.has_business_role(business_id, array['owner','manager']) and (recorded_by is null or recorded_by = auth.uid()));
create policy "managers update expenses" on public.expenses for update using (public.has_business_role(business_id, array['owner','manager'])) with check (public.has_business_role(business_id, array['owner','manager']));

create policy "members read stock movements" on public.stock_movements for select using (public.is_business_member(business_id));
create policy "managers record stock movements" on public.stock_movements for insert to authenticated with check (public.has_business_role(business_id, array['owner','manager']));

create policy "members read debts" on public.customer_debts for select using (public.is_business_member(business_id));
create policy "cashiers create debts" on public.customer_debts for insert to authenticated with check (public.has_business_role(business_id, array['owner','manager','cashier']));
create policy "managers update debts" on public.customer_debts for update using (public.has_business_role(business_id, array['owner','manager'])) with check (public.has_business_role(business_id, array['owner','manager']));

create policy "members read debt payments" on public.debt_payments for select using (public.is_business_member(business_id));
create policy "cashiers record debt payments" on public.debt_payments for insert to authenticated with check (public.has_business_role(business_id, array['owner','manager','cashier']) and (received_by is null or received_by = auth.uid()));

-- Important: create the owner membership row from a trusted onboarding RPC/transaction
-- after inserting a business. Do not expose the Supabase service-role key in either app.
