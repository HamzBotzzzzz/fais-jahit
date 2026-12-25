# FAIS JAHIT — Permak & Perbaikan Pakaian

Aplikasi lengkap untuk studio permak **FAIS JAHIT** (Weru Lor, Kabupaten Cirebon):
website customer, form order multi-langkah, pelacakan order tanpa akun,
panel admin mobile-first (menu grid ikon, daftar berbentuk kartu tanpa tabel di HP, label status pendek, chart order 7 hari & per status dari data real), database Supabase (PostgreSQL + RLS + Storage), dan aplikasi Android native Kotlin di folder `android-native/`.

> FAIS JAHIT melayani permak dan perbaikan pakaian, **bukan** pembuatan baju
> atau celana baru. Batasan ini ditampilkan di homepage, katalog, dan form order.

- WhatsApp bisnis: `6288214989352`
- Lokasi: `7GW6+PC7 Weru Lor, Kabupaten Cirebon, Jawa Barat, Indonesia`
- Bahasa: Indonesia · Mata uang: IDR · Zona waktu: Asia/Jakarta

## Arsitektur

| Bagian | Teknologi |
|---|---|
| Frontend | Next.js (App Router) + TypeScript, **static export** (`out/`) |
| Backend | Supabase: PostgreSQL, Auth, Storage, RPC `SECURITY DEFINER` |
| Android | Native Kotlin (`id.faisjahit.app`, folder `android-native/`), tanpa WebView |
| Desain | Pure White `#FFFFFF` dominan, Near Black `#171717` teks/kontras, Electric Blue `#3867FF` tombol/link/active; Cormorant Garamond + DM Sans; ikon Lucide |

Karena static export, tidak ada Next API routes. Semua operasi sensitif
berjalan di Supabase:

- **Guest** hanya bisa lewat RPC `submit_order`, `track_order`,
  `customer_respond_price`, `customer_request_cancel` + upload foto ke bucket
  privat (INSERT saja). Tabel `orders` tidak bisa dibaca anon (RLS).
- **Tracking** memakai token acak; yang disimpan di database hanya hash
  SHA-256-nya. Link pelacakan: `/lacak/?no=FJ-00001&token=...`.
- **Idempotency**: setiap draft order punya `idempotency_key` unik; submit
  dobel mengembalikan order yang sama.
- **Admin** login Supabase Auth dan wajib `profiles.role = 'admin'` (RLS
  `is_admin()`). Service-role key tidak pernah ada di client.

### Mode demo lokal

Selama `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` kosong,
aplikasi berjalan dalam **mode demo lokal** (banner jelas di UI): seluruh
alur customer + admin berfungsi dengan data di `localStorage` perangkat itu
saja. Ini untuk pengujian, **bukan** production. Admin demo membuat password
sendiri saat pertama kali membuka `/admin` (tidak ada password bawaan).
Begitu env Supabase terisi, mode demo mati dan login admin wajib Supabase Auth.

## Menjalankan lokal

```bash
npm install
npm run dev          # http://localhost:3000 (mode demo lokal)
npm test             # unit + E2E lokal (vitest)
npm run build        # static export ke out/
```

## Menghubungkan Supabase (aksi eksternal yang diperlukan)

Belum ada kredensial Supabase di repo ini — langkah ini harus dilakukan
pemilik bisnis sekali saja:

1. Buat project di <https://supabase.com> (region terdekat, mis. Singapore).
2. Buka **SQL Editor**, tempel seluruh isi
   [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql),
   lalu **Run**. Ini membuat semua tabel, RLS, RPC, bucket storage
   `order-images`, dan seed 6 layanan + portfolio contoh + pengaturan bisnis.
3. Buat akun admin: **Authentication → Users → Add user** (email + password
   admin). Salin `id` (UUID) user tersebut.
4. Di **SQL Editor**, beri role admin (ganti UUID-nya):

   ```sql
   insert into public.profiles (id, role, full_name)
   values ('UUID-USER-ADMIN', 'admin', 'Admin FAIS JAHIT');
   ```

5. Ambil **Project URL** dan **publishable key** (`sb_publishable_...`) atau
   **anon public key** lama dari
   **Project Settings → API**, lalu isi environment:

   ```bash
   cp .env.example .env.local
   # NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   # NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_... (atau anon key eyJ...)
   ```

6. `npm run build` ulang. Banner demo hilang = mode Supabase aktif.
   Uji: buat order dari `/pesan`, lalu login `/admin` dengan akun langkah 3.

Jangan pernah menaruh `service_role` key di `.env.local` / client.

## Deploy website (Vercel)

1. Import repo ini ke Vercel (framework: Next.js, output static export otomatis).
2. Isi env `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   di **Project Settings → Environment Variables**.
3. Deploy. Tanpa env tersebut, situs ter-deploy dalam mode demo lokal.

## Android (APK)

App ID `id.faisjahit.app`, nama **FAIS JAHIT**, icon + splash custom
(`scripts/make-icons.py`), status bar putih (ikon gelap), tombol back mengikuti
navigasi web, upload foto dari galeri/kamera lewat file chooser WebView.

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

APK yang dibundel **tanpa** env Supabase berjalan dalam mode demo lokal.
Untuk APK production: isi `.env.local` (langkah Supabase di atas), build
ulang web + `npx cap sync android` + `assembleDebug` (atau `assembleRelease`
dengan keystore rilis milik bisnis untuk Play Store).

Install APK debug di HP Android: salin file `.apk` ke HP, buka file-nya,
izinkan "install dari sumber tidak dikenal" bila diminta, lalu Install.

## Struktur

```
src/app/            halaman: / (home), /pesan, /lacak, /admin
src/components/     UI bersama + panel admin
src/lib/core.ts     tipe, status workflow, aturan bisnis (sumber kebenaran)
src/lib/demo-repo.ts    repository mode demo lokal (teruji E2E)
src/lib/supabase-repo.ts repository mode Supabase
supabase/migrations/0001_init.sql   skema + RLS + RPC + storage + seed
tests/              vitest: unit + alur E2E lokal
android/            project Capacitor Android
assets/             icon & splash sumber
```

## Alur status order

`PENDING → ACCEPTED → WAITING_FOR_PICKUP / WAITING_FOR_DROPOFF →
ITEM_RECEIVED → IN_PROGRESS → READY → SHIPPING → COMPLETED`
(samping: `REJECTED`, `CANCELLED`).

- Admin menerima order wajib mengisi harga final, ongkos jemput
  (jemput Rp1.000–Rp3.000 ditentukan admin; antar sendiri Rp0), dan estimasi.
- Customer harus menyetujui harga sebelum pakaian diterima/dikerjakan.
- Batal: `PENDING` langsung; sesudah diterima perlu persetujuan admin;
  `COMPLETED` tidak bisa dibatalkan. Tolak/batal wajib alasan.
- Setiap perubahan status tercatat di `order_status_history`.

> Catatan 25 Des 2026: tempelan `0001_init.sql` dari HP terpotong setelah
> tabel `order_images`. Sisa skema ada di
> `supabase/migrations/0002_complete_remaining_schema.sql`, dipecah 10 bagian
> kecil di `supabase/migrations/0002-completion/part-01.sql` … `part-10.sql`
> untuk ditempel berurutan dari HP (idempotent, aman di-run ulang).
