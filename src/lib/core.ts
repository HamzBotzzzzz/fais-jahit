// FAIS JAHIT — tipe inti + aturan workflow order (sumber kebenaran tunggal,
// dipakai UI, demo store, dan dicerminkan di SQL RPC).

export const BUSINESS = {
  name: "FAIS JAHIT",
  tagline: "Jahitan yang lebih pas.",
  whatsapp: "6288214989352",
  address: "7GW6+PC7 Weru Lor, Kabupaten Cirebon, Jawa Barat, Indonesia",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=7GW6%2BPC7%2BWeru%2BLor%2BKabupaten%2BCirebon",
  limitation:
    "FAIS JAHIT melayani permak dan perbaikan pakaian, bukan pembuatan baju atau celana baru.",
} as const;

export const ORDER_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "WAITING_FOR_PICKUP",
  "WAITING_FOR_DROPOFF",
  "ITEM_RECEIVED",
  "IN_PROGRESS",
  "READY",
  "SHIPPING",
  "COMPLETED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Menunggu konfirmasi",
  ACCEPTED: "Diterima — menunggu persetujuan harga",
  REJECTED: "Ditolak",
  WAITING_FOR_PICKUP: "Menunggu penjemputan",
  WAITING_FOR_DROPOFF: "Menunggu diantar ke workshop",
  ITEM_RECEIVED: "Pakaian diterima",
  IN_PROGRESS: "Sedang dikerjakan",
  READY: "Selesai — siap diambil/dikirim",
  SHIPPING: "Dalam pengiriman",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

/** Label pendek untuk chip/kartu sempit di HP — kata utuh, tidak pecah per suku kata. */
export const STATUS_SHORT_LABELS: Record<OrderStatus, string> = {
  PENDING: "Menunggu",
  ACCEPTED: "Diterima",
  REJECTED: "Ditolak",
  WAITING_FOR_PICKUP: "Dijemput",
  WAITING_FOR_DROPOFF: "Diantar",
  ITEM_RECEIVED: "Pakaian diterima",
  IN_PROGRESS: "Dikerjakan",
  READY: "Siap",
  SHIPPING: "Dikirim",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const TERMINAL_STATUSES: OrderStatus[] = ["REJECTED", "COMPLETED", "CANCELLED"];

/** Transisi status yang sah. Di luar daftar ini = ditolak di semua lapisan. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF", "ITEM_RECEIVED", "CANCELLED"],
  WAITING_FOR_PICKUP: ["ITEM_RECEIVED", "ACCEPTED", "CANCELLED"],
  WAITING_FOR_DROPOFF: ["ITEM_RECEIVED", "ACCEPTED", "CANCELLED"],
  ITEM_RECEIVED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["READY", "CANCELLED"],
  READY: ["SHIPPING", "COMPLETED"],
  SHIPPING: ["COMPLETED"],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export const CLOTHING_TYPES = ["Baju", "Celana", "Rok", "Jaket", "Lainnya"] as const;
export const ALTERATION_TYPES = [
  "Potong panjang/pendek",
  "Permak ukuran",
  "Ganti kancing",
  "Ganti resleting",
  "Perbaikan jahitan",
  "Lainnya",
] as const;

export type PickupMethod = "jemput" | "antar";

export interface Service {
  id: string;
  name: string;
  description: string;
  priceFrom: number | null; // harga indikatif "mulai dari", null = tanya admin
  active: boolean;
  sortOrder: number;
}

export interface PortfolioItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null; // foto asli dari admin; null = panel ilustrasi
  isIllustration: boolean;
  active: boolean;
  sortOrder: number;
}

export interface Review {
  id: string;
  customerName: string;
  rating: number;
  body: string;
  approved: boolean;
  createdAt: string;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  whatsapp: string;
  address: string;
  openingHours: string;
  announcement: string;
}

export interface OrderImage {
  id: string;
  name: string;
  path: string | null; // path di Supabase Storage (mode Supabase)
  dataUrl: string | null; // mode demo lokal
  signedUrl?: string | null; // diisi saat admin membuka detail (mode Supabase)
}

export interface HistoryEntry {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string;
  actor: "customer" | "admin" | "system";
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  customerName: string;
  whatsapp: string;
  clothingType: string;
  alterationType: string;
  quantity: number;
  description: string;
  pickupMethod: PickupMethod;
  pickupAddress: string;
  pickupVillage: string;
  pickupNotes: string;
  mapsLink: string;
  status: OrderStatus;
  price: number | null;
  pickupFee: number | null;
  estimatedCompletion: string | null;
  priceApproved: boolean | null;
  cancellationRequested: boolean;
  rejectionReason: string;
  cancelReason: string;
  adminNoteVisible: string;
  paid: boolean;
  images: OrderImage[];
  history: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SubmitOrderInput {
  idempotencyKey: string;
  customerName: string;
  whatsapp: string;
  clothingType: string;
  alterationType: string;
  quantity: number;
  description: string;
  pickupMethod: PickupMethod;
  pickupAddress: string;
  pickupVillage: string;
  pickupNotes: string;
  mapsLink: string;
}

export interface Payment {
  id: string;
  orderId: string;
  orderNumber: string;
  amount: number;
  method: string;
  createdAt: string;
}

export const PICKUP_FEE_MIN = 1000;
export const PICKUP_FEE_MAX = 3000;

/** Validasi aturan bisnis saat admin menerima order. Return pesan error / null. */
export function validateAcceptance(
  order: Pick<Order, "pickupMethod">,
  price: number | null,
  pickupFee: number | null,
  estimatedCompletion: string | null
): string | null {
  if (price === null || !Number.isFinite(price) || price <= 0)
    return "Harga final wajib diisi dan lebih dari Rp0.";
  if (pickupFee === null || !Number.isFinite(pickupFee) || pickupFee < 0)
    return "Ongkos jemput wajib ditentukan admin.";
  if (order.pickupMethod === "jemput") {
    if (pickupFee < PICKUP_FEE_MIN || pickupFee > PICKUP_FEE_MAX)
      return `Ongkos jemput harus antara Rp${PICKUP_FEE_MIN.toLocaleString("id-ID")}–Rp${PICKUP_FEE_MAX.toLocaleString("id-ID")}.`;
  } else if (pickupFee !== 0) {
    return "Antar sendiri ke workshop: ongkos jemput harus Rp0.";
  }
  if (!estimatedCompletion) return "Estimasi tanggal selesai wajib diisi.";
  return null;
}

/**
 * Aturan pembatalan oleh customer:
 * - PENDING: langsung batal.
 * - ACCEPTED s/d IN_PROGRESS: perlu persetujuan admin (flag permintaan).
 * - READY/SHIPPING/COMPLETED/terminal: tidak bisa.
 */
export function customerCancelMode(
  status: OrderStatus
): "direct" | "request" | "forbidden" {
  if (status === "PENDING") return "direct";
  if (
    ["ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF", "ITEM_RECEIVED", "IN_PROGRESS"].includes(status)
  )
    return "request";
  return "forbidden";
}

/** Pekerjaan hanya boleh mulai setelah customer menyetujui harga. */
export function canStartWork(order: Pick<Order, "priceApproved">): boolean {
  return order.priceApproved === true;
}

/**
 * Harga sudah ditentukan, customer belum memutuskan. Selama keadaan ini order
 * TIDAK BOLEH lanjut ke jemput/antar/diterima/dikerjakan (gerbang anti-deadlock).
 */
export function waitingPriceApproval(
  order: Pick<Order, "price" | "priceApproved" | "status">
): boolean {
  return (
    order.price !== null &&
    order.priceApproved === null &&
    ["ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF"].includes(order.status)
  );
}

/** Customer masih boleh menyetujui/menolak harga (termasuk order terlanjur lanjut). */
export function customerCanRespondPrice(
  order: Pick<Order, "price" | "priceApproved" | "status">
): boolean {
  return waitingPriceApproval(order);
}

const PRICE_GATED: OrderStatus[] = [
  "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF", "ITEM_RECEIVED", "IN_PROGRESS",
];

/** Transisi yang benar-benar boleh ditampilkan/dijalankan untuk order ini. */
export function allowedAdminTransitions(
  order: Pick<Order, "status" | "priceApproved">
): OrderStatus[] {
  return TRANSITIONS[order.status].filter(
    (to) => !(PRICE_GATED.includes(to) && order.priceApproved !== true)
  );
}
