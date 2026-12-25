import type { BusinessSettings, PortfolioItem, Service } from "./core";
import { BUSINESS } from "./core";

export const SEED_SERVICES: Service[] = [
  { id: "svc-potong", name: "Potong panjang/pendek", description: "Potong celana, rok, atau lengan baju agar panjangnya pas — tidak kepanjangan, tidak menggantung.", priceFrom: null, active: true, sortOrder: 1 },
  { id: "svc-permak", name: "Permak ukuran", description: "Kecilkan atau sesuaikan ukuran pinggang, badan, dan lengan supaya pakaian kembali nyaman dipakai.", priceFrom: null, active: true, sortOrder: 2 },
  { id: "svc-kancing", name: "Ganti kancing", description: "Kancing lepas atau hilang diganti dan dijahit kuat, disesuaikan dengan kancing aslinya.", priceFrom: null, active: true, sortOrder: 3 },
  { id: "svc-resleting", name: "Ganti resleting", description: "Resleting macet atau rusak diganti baru untuk celana, rok, jaket, dan pakaian lainnya.", priceFrom: null, active: true, sortOrder: 4 },
  { id: "svc-jahitan", name: "Perbaikan jahitan", description: "Jahitan lepas, sobek kecil, dan bagian yang mulai terbuka dijahit ulang dengan rapi.", priceFrom: null, active: true, sortOrder: 5 },
  { id: "svc-lainnya", name: "Perbaikan lainnya", description: "Perbaikan pakaian lain di luar daftar — ceritakan kebutuhanmu, admin akan konfirmasi bisa atau tidaknya.", priceFrom: null, active: true, sortOrder: 6 },
];

export const SEED_PORTFOLIO: PortfolioItem[] = [
  { id: "pf-1", title: "Potong celana agar tidak menyapu lantai", description: "Contoh jenis pekerjaan: pemotongan panjang celana dengan penyelesaian kelim yang rapi.", imageUrl: null, isIllustration: true, active: true, sortOrder: 1 },
  { id: "pf-2", title: "Mengecilkan pinggang celana", description: "Contoh jenis pekerjaan: penyesuaian ukuran pinggang supaya pas tanpa sabuk tambahan.", imageUrl: null, isIllustration: true, active: true, sortOrder: 2 },
  { id: "pf-3", title: "Ganti resleting jaket", description: "Contoh jenis pekerjaan: penggantian resleting yang macet dengan yang baru dan lancar.", imageUrl: null, isIllustration: true, active: true, sortOrder: 3 },
];

export const SEED_SETTINGS: BusinessSettings = {
  businessName: BUSINESS.name,
  tagline: BUSINESS.tagline,
  whatsapp: BUSINESS.whatsapp,
  address: BUSINESS.address,
  openingHours: "Setiap hari — konfirmasi via WhatsApp",
  announcement: "",
};
