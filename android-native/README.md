# FAIS JAHIT — Aplikasi Android Native (Kotlin)

Aplikasi Android **native Kotlin** (bukan WebView/Capacitor) untuk studio permak
FAIS JAHIT, Weru Lor, Cirebon. Terhubung ke backend Supabase yang sama dengan
website Next.js di `../fais-jahit/`.

> FAIS JAHIT melayani permak dan perbaikan pakaian, **bukan** pembuatan baju
> atau celana baru.

- Package: `id.faisjahit.app` · versi 2.0 (versionCode 6) · minSdk 26 · targetSdk 34
- Palet: putih `#FFFFFF` dominan, near black `#171717`, electric blue `#3867FF`
- Bahasa Indonesia, IDR, Asia/Jakarta

## Arsitektur

Satu Activity, Android Views programmatic, **tanpa AndroidX, tanpa WebView,
tanpa library HTTP/JSON pihak ketiga** (HttpURLConnection + parser JSON sendiri),
supaya APK kecil (~0,9 MB) dan build pasti jalan.

| File | Isi |
|---|---|
| `Core.kt` | Model, label status, stepper, aksi admin berikutnya, validasi, format, agregasi chart (logika murni, ter-unit-test) |
| `Json.kt` | Parser/writer JSON murni |
| `Api.kt` | Klien Supabase REST/Auth/Storage + sesi admin tersimpan |
| `Ui.kt` | Komponen UI: kartu, tombol, field dengan error inline, stepper timeline, bar chart Canvas |
| `MainActivity.kt` | Semua layar: Beranda, Pesan (4 langkah + foto), Lacak (stepper + setujui harga), Admin (dashboard+chart, order, detail dengan satu tombol aksi kontekstual, layanan, portfolio, customer, laporan, pengaturan) |

Kontrak backend mengikuti persis website: RPC `submit_order`, `track_order`,
`customer_respond_price`, `customer_request_cancel`, `admin_transition_order`,
`admin_update_order`, `admin_dismiss_cancel`; tabel admin via REST + RLS;
foto ke bucket privat `order-images` (upload guest, signed URL untuk admin);
login admin Supabase Auth + `profiles.role='admin'`.

Kejelasan status (keluhan versi web) diselesaikan dengan: stepper timeline
vertikal besar, kartu penjelasan "order ada di tahap apa, siapa menunggu apa",
satu tombol aksi utama sesuai state, dan error validasi **inline di bawah
field yang salah** + dialog ringkasan.

## Build

1. Salin `supabase.properties.example` menjadi `supabase.properties`, isi
   `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (kunci publik; jangan pernah
   service-role). File ini tidak ikut zip/commit.
2. Build dengan Gradle 8.7 + JDK 17: `gradle assembleDebug`.
3. Unit test: `gradle :app:testDebugUnitTest`.

Keystore debug untuk build berikutnya disimpan di `signing/debug.keystore`
(tidak ikut zip) supaya APK berikutnya bisa install menimpa versi ini.
Catatan: APK Capacitor 1.4 ditandatangani keystore debug lain yang sudah tidak
ada, jadi **uninstall dulu aplikasi lama** sebelum install versi native 2.0.
Data order aman di Supabase; yang hilang hanya sesi login + daftar lacak lokal.

## Belum terverifikasi

Untuk Play Store perlu keystore rilis milik bisnis.

## v2.1 — gerbang persetujuan harga + Panduan admin
- Order tidak bisa lanjut ke jemput/antar/diterima/dikerjakan sebelum customer
  menyetujui harga: tombol lanjut disembunyikan, diganti kartu
  "MENUNGGU CUSTOMER MENYETUJUI HARGA" + chat WhatsApp + Ubah harga.
- Tombol setujui/tolak harga customer tampil di ACCEPTED dan WAITING_*
  (jalur penyelamat order yang terlanjur lanjut); admin bisa mengembalikan
  order WAITING_* ke tahap Diterima (butuh SQL 0003 di backend).
- Menu admin "Panduan": langkah 1–8 huruf besar bahasa sederhana +
  arti status + aturan emas. Versi cetak: PANDUAN-ADMIN-FAIS-JAHIT.pdf.
