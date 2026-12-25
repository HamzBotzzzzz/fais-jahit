-- FAIS JAHIT 0002 completion — BAGIAN 3 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

-- Katalog publik: hanya yang aktif (admin melihat semua).
drop policy if exists services_public_read on public.services;
create policy services_public_read on public.services
  for select using (active or public.is_admin());
drop policy if exists services_admin_write on public.services;
create policy services_admin_write on public.services
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists portfolio_public_read on public.portfolio;
create policy portfolio_public_read on public.portfolio
  for select using (active or public.is_admin());
drop policy if exists portfolio_admin_write on public.portfolio;
create policy portfolio_admin_write on public.portfolio
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists settings_public_read on public.business_settings;
create policy settings_public_read on public.business_settings
  for select using (true);
drop policy if exists settings_admin_write on public.business_settings;
create policy settings_admin_write on public.business_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- Ulasan: publik hanya yang disetujui admin.
drop policy if exists reviews_public_read on public.reviews;
create policy reviews_public_read on public.reviews
  for select using (approved or public.is_admin());
drop policy if exists reviews_admin_write on public.reviews;
create policy reviews_admin_write on public.reviews
  for all using (public.is_admin()) with check (public.is_admin());

-- Data order/customer/pembayaran: admin saja. Guest lewat RPC di bawah.
drop policy if exists customers_admin on public.customers;
create policy customers_admin on public.customers
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists orders_admin on public.orders;
create policy orders_admin on public.orders
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists order_items_admin on public.order_items;
create policy order_items_admin on public.order_items
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists order_images_admin on public.order_images;
create policy order_images_admin on public.order_images
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists order_history_admin on public.order_status_history;
create policy order_history_admin on public.order_status_history
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists payments_admin on public.payments;
create policy payments_admin on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

grant select on public.services, public.portfolio, public.business_settings, public.reviews
  to anon, authenticated;
grant select, insert, update, delete on
  public.profiles, public.customers, public.services, public.orders,
  public.order_items, public.order_images, public.order_status_history,
  public.payments, public.portfolio, public.reviews, public.business_settings
  to authenticated;
