-- HUSHBUY catalog and orders
create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null,
  price numeric(12,2) not null check (price >= 0),
  image text not null,
  is_available boolean not null default true,
  is_featured boolean not null default false,\n  is_original boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  address text not null default '',
  comment text not null default '',
  items jsonb not null,
  total numeric(12,2) not null check (total >= 0),
  status text not null default 'new' check (status in ('new','confirmed','completed','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.telegram_admin_sessions (
  telegram_user_id bigint primary key,
  chat_id bigint not null,
  step text not null default 'idle',
  draft jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.telegram_admin_sessions enable row level security;

drop policy if exists "Public can read available products" on public.products;
create policy "Public can read available products"
on public.products for select to anon, authenticated
using (is_available = true);

grant select on public.products to anon, authenticated;

-- Product photos are uploaded only by the trusted Telegram Edge Function.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = excluded.public;

-- No public write policies are created. Orders and bot sessions remain server-only.
