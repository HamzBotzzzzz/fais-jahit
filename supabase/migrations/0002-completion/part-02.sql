-- FAIS JAHIT 0002 completion — BAGIAN 2 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_customers_touch on public.customers;
create trigger trg_customers_touch before update on public.customers
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_services_touch on public.services;
create trigger trg_services_touch before update on public.services
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_orders_touch on public.orders;
create trigger trg_orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_portfolio_touch on public.portfolio;
create trigger trg_portfolio_touch before update on public.portfolio
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_settings_touch on public.business_settings;
create trigger trg_settings_touch before update on public.business_settings
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------ admin ----
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- -------------------------------------------------------------------- RLS ----
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.services enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_images enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payments enable row level security;
alter table public.portfolio enable row level security;
alter table public.reviews enable row level security;
alter table public.business_settings enable row level security;

-- profiles: lihat profil sendiri; admin kelola semua.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());
