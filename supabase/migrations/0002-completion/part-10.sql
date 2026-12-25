-- FAIS JAHIT 0002 completion — BAGIAN 10 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-images', 'order-images', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists order_images_guest_insert on storage.objects;
create policy order_images_guest_insert on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'order-images'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.(jpg|png|webp)$'
  );
drop policy if exists order_images_admin_read on storage.objects;
create policy order_images_admin_read on storage.objects
  for select to authenticated
  using (bucket_id = 'order-images' and public.is_admin());
drop policy if exists order_images_admin_delete on storage.objects;
create policy order_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'order-images' and public.is_admin());

-- ---------------------------------------------------------------- seed ----
insert into public.business_settings (id) values (1) on conflict (id) do nothing;

insert into public.services (name, description, price_from, active, sort_order)
select v.name, v.description, v.price_from::integer, v.active, v.sort_order
from (values
  ('Potong panjang/pendek', 'Potong celana, rok, atau lengan baju agar panjangnya pas — tidak kepanjangan, tidak menggantung.', null, true, 1),
  ('Permak ukuran', 'Kecilkan atau sesuaikan ukuran pinggang, badan, dan lengan supaya pakaian kembali nyaman dipakai.', null, true, 2),
  ('Ganti kancing', 'Kancing lepas atau hilang diganti dan dijahit kuat, disesuaikan dengan kancing aslinya.', null, true, 3),
  ('Ganti resleting', 'Resleting macet atau rusak diganti baru untuk celana, rok, jaket, dan pakaian lainnya.', null, true, 4),
  ('Perbaikan jahitan', 'Jahitan lepas, sobek kecil, dan bagian yang mulai terbuka dijahit ulang dengan rapi.', null, true, 5),
  ('Perbaikan lainnya', 'Perbaikan pakaian lain di luar daftar — ceritakan kebutuhanmu, admin akan konfirmasi bisa atau tidaknya.', null, true, 6)
) as v(name, description, price_from, active, sort_order)
where not exists (select 1 from public.services s where s.name = v.name);

insert into public.portfolio (title, description, image_url, is_illustration, active, sort_order)
select v.title, v.description, v.image_url, v.is_illustration, v.active, v.sort_order
from (values
  ('Potong celana agar tidak menyapu lantai', 'Contoh jenis pekerjaan: pemotongan panjang celana dengan penyelesaian kelim yang rapi.', null, true, true, 1),
  ('Mengecilkan pinggang celana', 'Contoh jenis pekerjaan: penyesuaian ukuran pinggang supaya pas tanpa sabuk tambahan.', null, true, true, 2),
  ('Ganti resleting jaket', 'Contoh jenis pekerjaan: penggantian resleting yang macet dengan yang baru dan lancar.', null, true, true, 3)
) as v(title, description, image_url, is_illustration, active, sort_order)
where not exists (select 1 from public.portfolio p where p.title = v.title);

notify pgrst, 'reload schema';
