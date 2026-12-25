-- ============================================================
-- FAIS JAHIT — RESET DATABASE (bersihkan semua data order)
-- ============================================================
-- PERINGATAN: file ini MENGHAPUS PERMANEN semua order, customer,
-- pembayaran, ulasan, riwayat status, dan foto order.
-- Data yang sudah terhapus TIDAK BISA dikembalikan.
--
-- Cara pakai: buka Supabase > SQL Editor > New query,
-- tempel SELURUH isi file ini, lalu klik Run.
--
-- YANG TETAP AMAN (tidak dihapus):
--   - Layanan (services) dan portfolio
--   - Pengaturan bisnis (business_settings)
--   - Akun admin + peran admin (auth.users + profiles)
-- Nomor order berikutnya mulai lagi dari FJ-00001.
-- ============================================================

begin;

-- Urutan hapus mengikuti relasi antar-tabel (anak dulu, induk terakhir).
delete from public.payments;
delete from public.reviews;
delete from public.order_status_history;
delete from public.order_images;
delete from public.order_items;
delete from public.orders;
delete from public.customers;

-- Catatan: file foto di bucket storage TIDAK dihapus lewat SQL
-- (Supabase memblokirnya dan file fisiknya akan yatim).
-- Kosongkan bucket lewat dashboard: Storage > order-images >
-- pilih semua file > Delete. Urutan: kosongkan bucket DULU,
-- baru jalankan script ini, atau sesudahnya juga boleh.

-- Nomor order mulai lagi dari FJ-00001.
alter sequence public.order_number_seq restart with 1;

commit;

-- Pemeriksaan hasil: semua angka di bawah harus 0,
-- sedangkan layanan tetap 6 dan admin tetap 1.
select
  (select count(*) from public.orders)    as sisa_order,
  (select count(*) from public.customers) as sisa_customer,
  (select count(*) from public.payments)  as sisa_pembayaran,
  (select count(*) from public.services)  as layanan_tetap,
  (select count(*) from public.profiles where role = 'admin') as admin_tetap;
