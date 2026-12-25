// Mode Supabase: backend asli. Guest hanya bisa lewat RPC SECURITY DEFINER
// (submit/track/respond/cancel) + upload foto ke bucket privat (INSERT saja).
// Admin login via Supabase Auth dan harus punya profiles.role = 'admin' (RLS).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  BusinessSettings, Order, OrderStatus, Payment, PortfolioItem, Review, Service, SubmitOrderInput,
} from "./core";
import { normalizeWhatsapp, validateImageFile, extForKind, MAX_IMAGES } from "./validate";
import { randomToken, sha256Hex, uuid } from "./format";
import { SEED_SETTINGS } from "./seed";
import type { AdminPatch, Repo, SubmitResult } from "./repo";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function mapOrder(r: Row): Order {
  const items = (r.order_items as Row[] | undefined)?.[0];
  const images = ((r.order_images as Row[] | undefined) ?? []).map((i) => ({
    id: s(i.id), name: s(i.file_name), path: s(i.storage_path) || null, dataUrl: null,
  }));
  const history = ((r.order_status_history as Row[] | undefined) ?? [])
    .map((h) => ({
      id: s(h.id),
      fromStatus: (h.from_status as OrderStatus | null) ?? null,
      toStatus: h.to_status as OrderStatus,
      note: s(h.note),
      actor: (h.actor as "customer" | "admin" | "system") ?? "system",
      createdAt: s(h.created_at),
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    id: s(r.id),
    orderNumber: s(r.order_number),
    idempotencyKey: s(r.idempotency_key),
    customerName: s((r.customers as Row | undefined)?.full_name ?? r.customer_name),
    whatsapp: s((r.customers as Row | undefined)?.whatsapp ?? r.whatsapp),
    clothingType: s(items?.clothing_type ?? r.clothing_type),
    alterationType: s(items?.alteration_type ?? r.alteration_type),
    quantity: Number(items?.quantity ?? r.quantity ?? 1),
    description: s(items?.description ?? r.description),
    pickupMethod: (r.pickup_method as "jemput" | "antar") ?? "antar",
    pickupAddress: s(r.pickup_address),
    pickupVillage: s(r.pickup_village),
    pickupNotes: s(r.pickup_notes),
    mapsLink: s(r.maps_link),
    status: r.status as OrderStatus,
    price: n(r.price),
    pickupFee: n(r.pickup_fee),
    estimatedCompletion: (r.estimated_completion as string | null) ?? null,
    priceApproved: (r.price_approved as boolean | null) ?? null,
    cancellationRequested: Boolean(r.cancellation_requested),
    rejectionReason: s(r.rejection_reason),
    cancelReason: s(r.cancel_reason),
    adminNoteVisible: s(r.admin_note_visible),
    paid: Boolean(r.paid),
    images,
    history,
    createdAt: s(r.created_at),
    updatedAt: s(r.updated_at),
  };
}

const ORDER_SELECT =
  "*, customers(full_name, whatsapp), order_items(*), order_images(*), order_status_history(*)";

export class SupabaseRepo implements Repo {
  mode = "supabase" as const;
  private sb: SupabaseClient;
  constructor(url: string, anonKey: string) {
    this.sb = createClient(url, anonKey);
  }

  async listServices(): Promise<Service[]> {
    const { data, error } = await this.sb.from("services").select("*").order("sort_order");
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: s(r.id), name: s(r.name), description: s(r.description),
      priceFrom: n(r.price_from), active: Boolean(r.active), sortOrder: Number(r.sort_order ?? 0),
    }));
  }
  async listPortfolio(): Promise<PortfolioItem[]> {
    const { data, error } = await this.sb.from("portfolio").select("*").order("sort_order");
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: s(r.id), title: s(r.title), description: s(r.description),
      imageUrl: (r.image_url as string | null) ?? null,
      isIllustration: Boolean(r.is_illustration), active: Boolean(r.active),
      sortOrder: Number(r.sort_order ?? 0),
    }));
  }
  async listApprovedReviews(): Promise<Review[]> {
    const { data, error } = await this.sb.from("reviews").select("*").eq("approved", true).order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: s(r.id), customerName: s(r.customer_name), rating: Number(r.rating),
      body: s(r.body), approved: true, createdAt: s(r.created_at),
    }));
  }
  async getSettings(): Promise<BusinessSettings> {
    const { data } = await this.sb.from("business_settings").select("*").eq("id", 1).maybeSingle();
    if (!data) return SEED_SETTINGS;
    return {
      businessName: s(data.business_name), tagline: s(data.tagline), whatsapp: s(data.whatsapp),
      address: s(data.address), openingHours: s(data.opening_hours), announcement: s(data.announcement),
    };
  }

  async submitOrder(input: SubmitOrderInput, files: File[]): Promise<SubmitResult> {
    const wa = normalizeWhatsapp(input.whatsapp);
    if (!wa) throw new Error("Nomor WhatsApp tidak valid.");
    if (files.length > MAX_IMAGES) throw new Error(`Maksimal ${MAX_IMAGES} foto per order.`);
    const imagePaths: { path: string; name: string }[] = [];
    for (const f of files) {
      const v = await validateImageFile(f);
      if ("error" in v) throw new Error(`Foto "${f.name}": ${v.error}`);
      const path = `${input.idempotencyKey}/${uuid()}.${extForKind(v.kind)}`;
      const { error } = await this.sb.storage.from("order-images").upload(path, f, {
        contentType: f.type || "image/jpeg", upsert: false,
      });
      if (error) throw new Error(`Gagal mengunggah foto "${f.name}": ${error.message}`);
      imagePaths.push({ path, name: f.name });
    }
    const token = randomToken();
    const { data, error } = await this.sb.rpc("submit_order", {
      p: {
        idempotency_key: input.idempotencyKey,
        token_hash: await sha256Hex(token),
        customer_name: input.customerName.trim(),
        whatsapp: wa,
        clothing_type: input.clothingType,
        alteration_type: input.alterationType,
        quantity: input.quantity,
        description: input.description.trim(),
        pickup_method: input.pickupMethod,
        pickup_address: input.pickupAddress.trim(),
        pickup_village: input.pickupVillage.trim(),
        pickup_notes: input.pickupNotes.trim(),
        maps_link: input.mapsLink.trim(),
        image_paths: imagePaths,
      },
    });
    if (error) throw new Error(error.message);
    const row = data as Row;
    const order = mapOrder(row);
    const duplicate = Boolean(row.duplicate);
    return { order, token: duplicate ? null : token, duplicate };
  }

  async trackOrder(orderNumber: string, token: string): Promise<Order | null> {
    const { data, error } = await this.sb.rpc("track_order", {
      p_order_number: orderNumber.trim().toUpperCase(),
      p_token_hash: await sha256Hex(token.trim()),
    });
    if (error || !data) return null;
    return mapOrder(data as Row);
  }
  async customerRespondPrice(orderNumber: string, token: string, approve: boolean) {
    const { data, error } = await this.sb.rpc("customer_respond_price", {
      p_order_number: orderNumber.trim().toUpperCase(),
      p_token_hash: await sha256Hex(token.trim()),
      p_approve: approve,
    });
    if (error) throw new Error(error.message);
    return mapOrder(data as Row);
  }
  async customerRequestCancel(orderNumber: string, token: string, reason: string) {
    const { data, error } = await this.sb.rpc("customer_request_cancel", {
      p_order_number: orderNumber.trim().toUpperCase(),
      p_token_hash: await sha256Hex(token.trim()),
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
    return mapOrder(data as Row);
  }

  // ---- Admin: Supabase Auth + profiles.role='admin' ----
  async adminNeedsSetup() { return false; }
  async adminSetup() { throw new Error("Mode Supabase: akun admin dibuat lewat Supabase Auth (lihat README)."); }
  async adminSignIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error("Login gagal: " + error.message);
    if (!(await this.adminIsSignedIn())) {
      await this.sb.auth.signOut();
      throw new Error("Akun ini belum diberi role admin (tabel profiles). Lihat README.");
    }
  }
  async adminSignOut() { await this.sb.auth.signOut(); }
  async adminIsSignedIn() {
    const { data } = await this.sb.auth.getUser();
    if (!data.user) return false;
    const { data: prof } = await this.sb.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    return prof?.role === "admin";
  }

  async adminListOrders(): Promise<Order[]> {
    const { data, error } = await this.sb.from("orders").select(ORDER_SELECT).order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const orders = (data ?? []).map((r) => mapOrder(r as Row));
    // Signed URL untuk foto (bucket privat, admin saja via RLS storage).
    for (const o of orders) {
      for (const img of o.images) {
        if (img.path) {
          const { data: signed } = await this.sb.storage.from("order-images").createSignedUrl(img.path, 3600);
          img.signedUrl = signed?.signedUrl ?? null;
        }
      }
    }
    return orders;
  }

  async adminTransition(orderId: string, to: OrderStatus, opts: { reason?: string; patch?: AdminPatch }) {
    const { data, error } = await this.sb.rpc("admin_transition_order", {
      p_order_id: orderId,
      p_to: to,
      p_reason: opts.reason ?? "",
      p_price: opts.patch?.price ?? null,
      p_pickup_fee: opts.patch?.pickupFee ?? null,
      p_estimated_completion: opts.patch?.estimatedCompletion ?? null,
      p_admin_note: opts.patch?.adminNoteVisible ?? null,
    });
    if (error) throw new Error(error.message);
    return mapOrder(data as Row);
  }
  async adminUpdateOrder(orderId: string, patch: AdminPatch) {
    const { data, error } = await this.sb.rpc("admin_update_order", {
      p_order_id: orderId,
      p_price: patch.price ?? null,
      p_pickup_fee: patch.pickupFee ?? null,
      p_estimated_completion: patch.estimatedCompletion ?? null,
      p_admin_note: patch.adminNoteVisible ?? null,
      p_paid: patch.paid ?? null,
    });
    if (error) throw new Error(error.message);
    return mapOrder(data as Row);
  }
  async adminDismissCancelRequest(orderId: string) {
    const { data, error } = await this.sb.rpc("admin_dismiss_cancel", { p_order_id: orderId });
    if (error) throw new Error(error.message);
    return mapOrder(data as Row);
  }

  async adminSaveService(svc: Service) {
    const row = { name: svc.name, description: svc.description, price_from: svc.priceFrom, active: svc.active, sort_order: svc.sortOrder };
    const q = svc.id && !svc.id.startsWith("new-")
      ? this.sb.from("services").update(row).eq("id", svc.id)
      : this.sb.from("services").insert(row);
    const { error } = await q;
    if (error) throw new Error(error.message);
  }
  async adminDeleteService(id: string) {
    const { error } = await this.sb.from("services").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }
  async adminSavePortfolio(p: PortfolioItem) {
    const row = { title: p.title, description: p.description, image_url: p.imageUrl, is_illustration: p.isIllustration, active: p.active, sort_order: p.sortOrder };
    const q = p.id && !p.id.startsWith("new-")
      ? this.sb.from("portfolio").update(row).eq("id", p.id)
      : this.sb.from("portfolio").insert(row);
    const { error } = await q;
    if (error) throw new Error(error.message);
  }
  async adminDeletePortfolio(id: string) {
    const { error } = await this.sb.from("portfolio").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }
  async adminListReviews(): Promise<Review[]> {
    const { data, error } = await this.sb.from("reviews").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: s(r.id), customerName: s(r.customer_name), rating: Number(r.rating),
      body: s(r.body), approved: Boolean(r.approved), createdAt: s(r.created_at),
    }));
  }
  async adminSaveReview(r: Review) {
    const row = { customer_name: r.customerName, rating: r.rating, body: r.body, approved: r.approved };
    const q = r.id && !r.id.startsWith("new-")
      ? this.sb.from("reviews").update(row).eq("id", r.id)
      : this.sb.from("reviews").insert(row);
    const { error } = await q;
    if (error) throw new Error(error.message);
  }
  async adminDeleteReview(id: string) {
    const { error } = await this.sb.from("reviews").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }
  async adminSaveSettings(st: BusinessSettings) {
    const { error } = await this.sb.from("business_settings").upsert({
      id: 1, business_name: st.businessName, tagline: st.tagline, whatsapp: st.whatsapp,
      address: st.address, opening_hours: st.openingHours, announcement: st.announcement,
    });
    if (error) throw new Error(error.message);
  }
  async adminListPayments(): Promise<Payment[]> {
    const { data, error } = await this.sb.from("payments").select("*, orders(order_number)").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: s(r.id), orderId: s(r.order_id),
      orderNumber: s((r.orders as Row | undefined)?.order_number),
      amount: Number(r.amount), method: s(r.method), createdAt: s(r.created_at),
    }));
  }
  async adminRecordPayment(orderId: string, amount: number, method: string) {
    const { error } = await this.sb.from("payments").insert({ order_id: orderId, amount, method: method || "Tunai" });
    if (error) throw new Error(error.message);
    const { error: e2 } = await this.sb.from("orders").update({ paid: true }).eq("id", orderId);
    if (e2) throw new Error(e2.message);
  }
}
