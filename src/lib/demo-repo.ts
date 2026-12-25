// Mode demo lokal: seluruh logika bisnis berjalan di perangkat ini (localStorage).
// Dipakai supaya aplikasi bisa diuji end-to-end sebelum Supabase terhubung.
// Di UI selalu diberi label jelas; TIDAK diklaim sebagai database production.
import {
  BusinessSettings, Order, OrderStatus, Payment, PortfolioItem, Review, Service,
  SubmitOrderInput, canStartWork, canTransition, customerCancelMode, validateAcceptance,
} from "./core";
import { normalizeWhatsapp, validateImageFile, MAX_IMAGES } from "./validate";
import { randomToken, sha256Hex, uuid } from "./format";
import { SEED_PORTFOLIO, SEED_SERVICES, SEED_SETTINGS } from "./seed";
import type { AdminPatch, Repo, SubmitResult } from "./repo";

export interface KVStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export function browserStorage(): KVStorage {
  return {
    get: (k) => (typeof window === "undefined" ? null : window.localStorage.getItem(k)),
    set: (k, v) => window.localStorage.setItem(k, v),
  };
}

interface DemoState {
  seq: number;
  orders: (Order & { tokenHash: string })[];
  services: Service[];
  portfolio: PortfolioItem[];
  reviews: Review[];
  settings: BusinessSettings;
  payments: Payment[];
  admin: { salt: string; hash: string } | null;
}

const KEY = "faisjahit_demo_v1";
const SESSION_KEY = "faisjahit_demo_admin_session";

function freshState(): DemoState {
  return {
    seq: 0,
    orders: [],
    services: structuredClone(SEED_SERVICES),
    portfolio: structuredClone(SEED_PORTFOLIO),
    reviews: [],
    settings: structuredClone(SEED_SETTINGS),
    payments: [],
    admin: null,
  };
}

async function fileToDataUrl(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk)
    bin += String.fromCharCode(...buf.subarray(i, i + chunk));
  return `data:${file.type || "image/jpeg"};base64,${btoa(bin)}`;
}

export class DemoRepo implements Repo {
  mode = "demo" as const;
  constructor(private storage: KVStorage) {}

  private load(): DemoState {
    const raw = this.storage.get(KEY);
    if (!raw) return freshState();
    try {
      return { ...freshState(), ...(JSON.parse(raw) as DemoState) };
    } catch {
      return freshState();
    }
  }
  private save(s: DemoState) {
    this.storage.set(KEY, JSON.stringify(s));
  }
  private publicOrder(o: Order & { tokenHash: string }): Order {
    const { tokenHash: _omit, ...rest } = o;
    return structuredClone(rest);
  }
  private pushHistory(o: Order, from: OrderStatus | null, to: OrderStatus, note: string, actor: "customer" | "admin" | "system") {
    o.history.push({ id: uuid(), fromStatus: from, toStatus: to, note, actor, createdAt: new Date().toISOString() });
    o.updatedAt = new Date().toISOString();
  }

  async listServices() {
    return this.load().services.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  async listPortfolio() {
    return this.load().portfolio.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  async listApprovedReviews() {
    return this.load().reviews.filter((r) => r.approved);
  }
  async getSettings() {
    return this.load().settings;
  }

  async submitOrder(input: SubmitOrderInput, files: File[]): Promise<SubmitResult> {
    const state = this.load();
    const existing = state.orders.find((o) => o.idempotencyKey === input.idempotencyKey);
    if (existing) return { order: this.publicOrder(existing), token: null, duplicate: true };

    const wa = normalizeWhatsapp(input.whatsapp);
    if (!wa) throw new Error("Nomor WhatsApp tidak valid.");
    if (!input.customerName.trim()) throw new Error("Nama wajib diisi.");
    if (input.quantity < 1 || input.quantity > 50) throw new Error("Jumlah pakaian tidak valid.");
    if (input.pickupMethod === "jemput" && !input.pickupAddress.trim())
      throw new Error("Alamat penjemputan wajib diisi.");
    if (files.length > MAX_IMAGES) throw new Error(`Maksimal ${MAX_IMAGES} foto per order.`);

    const images = [];
    for (const f of files) {
      const v = await validateImageFile(f);
      if ("error" in v) throw new Error(`Foto "${f.name}": ${v.error}`);
      images.push({ id: uuid(), name: f.name, path: null, dataUrl: await fileToDataUrl(f) });
    }

    const token = randomToken();
    state.seq += 1;
    const now = new Date().toISOString();
    const order: Order & { tokenHash: string } = {
      id: uuid(),
      orderNumber: `FJ-${String(state.seq).padStart(5, "0")}`,
      idempotencyKey: input.idempotencyKey,
      customerName: input.customerName.trim(),
      whatsapp: wa,
      clothingType: input.clothingType,
      alterationType: input.alterationType,
      quantity: input.quantity,
      description: input.description.trim(),
      pickupMethod: input.pickupMethod,
      pickupAddress: input.pickupAddress.trim(),
      pickupVillage: input.pickupVillage.trim(),
      pickupNotes: input.pickupNotes.trim(),
      mapsLink: input.mapsLink.trim(),
      status: "PENDING",
      price: null,
      pickupFee: input.pickupMethod === "antar" ? 0 : null,
      estimatedCompletion: null,
      priceApproved: null,
      cancellationRequested: false,
      rejectionReason: "",
      cancelReason: "",
      adminNoteVisible: "",
      paid: false,
      images,
      history: [],
      createdAt: now,
      updatedAt: now,
      tokenHash: await sha256Hex(token),
    };
    this.pushHistory(order, null, "PENDING", "Order diterima, menunggu konfirmasi admin.", "customer");
    state.orders.unshift(order);
    this.save(state);
    return { order: this.publicOrder(order), token, duplicate: false };
  }

  private async findByToken(state: DemoState, orderNumber: string, token: string) {
    const o = state.orders.find((x) => x.orderNumber === orderNumber.trim().toUpperCase());
    if (!o) return null;
    if ((await sha256Hex(token.trim())) !== o.tokenHash) return null;
    return o;
  }

  async trackOrder(orderNumber: string, token: string) {
    const o = await this.findByToken(this.load(), orderNumber, token);
    return o ? this.publicOrder(o) : null;
  }

  async customerRespondPrice(orderNumber: string, token: string, approve: boolean) {
    const state = this.load();
    const o = await this.findByToken(state, orderNumber, token);
    if (!o) throw new Error("Order tidak ditemukan. Periksa nomor order dan token.");
    if (o.price === null) throw new Error("Harga belum ditentukan admin.");
    if (!["ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF"].includes(o.status))
      throw new Error("Persetujuan harga tidak berlaku pada status saat ini.");
    if (o.priceApproved !== null)
      throw new Error("Harga sudah diputuskan customer sebelumnya.");
    if (approve) {
      o.priceApproved = true;
      this.pushHistory(o, o.status, o.status, "Customer menyetujui harga.", "customer");
    } else {
      o.priceApproved = false;
      o.cancellationRequested = true;
      this.pushHistory(o, o.status, o.status, "Customer tidak menyetujui harga dan meminta pembatalan.", "customer");
    }
    this.save(state);
    return this.publicOrder(o);
  }

  async customerRequestCancel(orderNumber: string, token: string, reason: string) {
    const state = this.load();
    const o = await this.findByToken(state, orderNumber, token);
    if (!o) throw new Error("Order tidak ditemukan. Periksa nomor order dan token.");
    const mode = customerCancelMode(o.status);
    if (mode === "forbidden") throw new Error("Order pada status ini tidak dapat dibatalkan.");
    if (mode === "direct") {
      const from = o.status;
      o.status = "CANCELLED";
      o.cancelReason = reason || "Dibatalkan customer sebelum diterima admin.";
      this.pushHistory(o, from, "CANCELLED", o.cancelReason, "customer");
    } else {
      o.cancellationRequested = true;
      this.pushHistory(o, o.status, o.status, `Customer meminta pembatalan: ${reason || "-"}`, "customer");
    }
    this.save(state);
    return this.publicOrder(o);
  }

  // ---- Admin (demo: password lokal first-run, hash SHA-256 + salt) ----
  async adminNeedsSetup() {
    return this.load().admin === null;
  }
  async adminSetup(password: string) {
    if (password.length < 8) throw new Error("Password admin minimal 8 karakter.");
    const state = this.load();
    if (state.admin) throw new Error("Password admin demo sudah dibuat.");
    const salt = randomToken();
    state.admin = { salt, hash: await sha256Hex(salt + password) };
    this.save(state);
    this.storage.set(SESSION_KEY, "1");
  }
  async adminSignIn(_email: string, password: string) {
    const state = this.load();
    if (!state.admin) throw new Error("Buat password admin demo terlebih dahulu.");
    const hash = await sha256Hex(state.admin.salt + password);
    if (hash !== state.admin.hash) throw new Error("Password salah.");
    this.storage.set(SESSION_KEY, "1");
  }
  async adminSignOut() {
    this.storage.set(SESSION_KEY, "");
  }
  async adminIsSignedIn() {
    return this.storage.get(SESSION_KEY) === "1" && this.load().admin !== null;
  }
  private requireAdmin() {
    if (this.storage.get(SESSION_KEY) !== "1") throw new Error("Belum login sebagai admin.");
  }

  async adminListOrders() {
    this.requireAdmin();
    return this.load().orders.map((o) => this.publicOrder(o));
  }

  async adminTransition(orderId: string, to: OrderStatus, opts: { reason?: string; patch?: AdminPatch }) {
    this.requireAdmin();
    const state = this.load();
    const o = state.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Order tidak ditemukan.");
    if (!canTransition(o.status, to))
      throw new Error(`Transisi ${o.status} → ${to} tidak valid.`);
    const patch = opts.patch ?? {};
    if (patch.price !== undefined) o.price = patch.price;
    if (patch.pickupFee !== undefined) o.pickupFee = patch.pickupFee;
    if (patch.estimatedCompletion !== undefined) o.estimatedCompletion = patch.estimatedCompletion;
    if (patch.adminNoteVisible !== undefined) o.adminNoteVisible = patch.adminNoteVisible;

    if (to === "ACCEPTED") {
      const err = validateAcceptance(o, o.price, o.pickupFee, o.estimatedCompletion);
      if (err) throw new Error(err);
    }
    if (
      ["WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF", "ITEM_RECEIVED", "IN_PROGRESS"].includes(to) &&
      !canStartWork(o)
    )
      throw new Error(
        "Customer belum menyetujui harga. Order belum bisa lanjut. Minta customer menyetujui harga dulu di menu Lacak."
      );
    if (to === "WAITING_FOR_PICKUP" && o.pickupMethod !== "jemput")
      throw new Error("Order ini antar sendiri, bukan penjemputan.");
    if (to === "WAITING_FOR_DROPOFF" && o.pickupMethod !== "antar")
      throw new Error("Order ini dijemput, bukan antar sendiri.");
    if (to === "REJECTED") {
      if (!opts.reason?.trim()) throw new Error("Alasan penolakan wajib diisi.");
      o.rejectionReason = opts.reason.trim();
    }
    if (to === "CANCELLED") {
      if (!opts.reason?.trim()) throw new Error("Alasan pembatalan wajib diisi.");
      o.cancelReason = opts.reason.trim();
      o.cancellationRequested = false;
    }
    const from = o.status;
    o.status = to;
    this.pushHistory(o, from, to, opts.reason?.trim() || "", "admin");
    this.save(state);
    return this.publicOrder(o);
  }

  async adminUpdateOrder(orderId: string, patch: AdminPatch) {
    this.requireAdmin();
    const state = this.load();
    const o = state.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Order tidak ditemukan.");
    if (patch.price !== undefined) {
      if (patch.price !== null && patch.price <= 0) throw new Error("Harga harus lebih dari Rp0.");
      o.price = patch.price;
      if (o.priceApproved) o.priceApproved = null; // harga berubah -> persetujuan ulang
    }
    if (patch.pickupFee !== undefined) o.pickupFee = patch.pickupFee;
    if (patch.estimatedCompletion !== undefined) o.estimatedCompletion = patch.estimatedCompletion;
    if (patch.adminNoteVisible !== undefined) o.adminNoteVisible = patch.adminNoteVisible;
    if (patch.paid !== undefined) o.paid = patch.paid;
    o.updatedAt = new Date().toISOString();
    this.save(state);
    return this.publicOrder(o);
  }

  async adminDismissCancelRequest(orderId: string) {
    this.requireAdmin();
    const state = this.load();
    const o = state.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Order tidak ditemukan.");
    o.cancellationRequested = false;
    this.pushHistory(o, o.status, o.status, "Admin menolak permintaan pembatalan, order dilanjutkan.", "admin");
    this.save(state);
    return this.publicOrder(o);
  }

  async adminSaveService(s: Service) {
    this.requireAdmin();
    const state = this.load();
    const i = state.services.findIndex((x) => x.id === s.id);
    if (i >= 0) state.services[i] = s; else state.services.push(s);
    this.save(state);
  }
  async adminDeleteService(id: string) {
    this.requireAdmin();
    const state = this.load();
    state.services = state.services.filter((x) => x.id !== id);
    this.save(state);
  }
  async adminSavePortfolio(p: PortfolioItem) {
    this.requireAdmin();
    const state = this.load();
    const i = state.portfolio.findIndex((x) => x.id === p.id);
    if (i >= 0) state.portfolio[i] = p; else state.portfolio.push(p);
    this.save(state);
  }
  async adminDeletePortfolio(id: string) {
    this.requireAdmin();
    const state = this.load();
    state.portfolio = state.portfolio.filter((x) => x.id !== id);
    this.save(state);
  }
  async adminListReviews() {
    this.requireAdmin();
    return this.load().reviews;
  }
  async adminSaveReview(r: Review) {
    this.requireAdmin();
    const state = this.load();
    const i = state.reviews.findIndex((x) => x.id === r.id);
    if (i >= 0) state.reviews[i] = r; else state.reviews.unshift(r);
    this.save(state);
  }
  async adminDeleteReview(id: string) {
    this.requireAdmin();
    const state = this.load();
    state.reviews = state.reviews.filter((x) => x.id !== id);
    this.save(state);
  }
  async adminSaveSettings(s: BusinessSettings) {
    this.requireAdmin();
    const state = this.load();
    state.settings = s;
    this.save(state);
  }
  async adminListPayments() {
    this.requireAdmin();
    return this.load().payments;
  }
  async adminRecordPayment(orderId: string, amount: number, method: string) {
    this.requireAdmin();
    const state = this.load();
    const o = state.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Order tidak ditemukan.");
    if (amount <= 0) throw new Error("Jumlah pembayaran harus lebih dari Rp0.");
    state.payments.unshift({
      id: uuid(), orderId, orderNumber: o.orderNumber, amount,
      method: method || "Tunai", createdAt: new Date().toISOString(),
    });
    o.paid = true;
    this.save(state);
  }
}
