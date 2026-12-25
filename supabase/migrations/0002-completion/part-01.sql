-- FAIS JAHIT 0002 completion — BAGIAN 1 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status text,
  to_status text not null,
  note text not null default '',
  actor text not null default 'system' check (actor in ('customer', 'admin', 'system')),
  created_at timestamptz not null default now()
);
create index if not exists order_history_order_idx on public.order_status_history (order_id, created_at);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  amount integer not null check (amount > 0),
  method text not null default 'Tunai',
  created_at timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);

create table if not exists public.portfolio (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  image_url text,
  is_illustration boolean not null default true,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  body text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.business_settings (
  id integer primary key check (id = 1),
  business_name text not null default 'FAIS JAHIT',
  tagline text not null default 'Jahitan yang lebih pas.',
  whatsapp text not null default '6288214989352',
  address text not null default '7GW6+PC7 Weru Lor, Kabupaten Cirebon, Jawa Barat, Indonesia',
  opening_hours text not null default 'Setiap hari — konfirmasi via WhatsApp',
  announcement text not null default '',
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------- updated_at ----
