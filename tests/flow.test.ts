import { beforeEach, describe, expect, it } from "vitest";
import { DemoRepo, type KVStorage } from "@/lib/demo-repo";
import type { SubmitOrderInput } from "@/lib/core";

function memoryStorage(): KVStorage {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
}

const baseInput = (key: string): SubmitOrderInput => ({
  idempotencyKey: key,
  customerName: "Sari Wulandari",
  whatsapp: "081234567890",
  clothingType: "Celana",
  alterationType: "Potong panjang/pendek",
  quantity: 2,
  description: "Celana kepanjangan 5 cm",
  pickupMethod: "jemput",
  pickupAddress: "Jl. Contoh No. 1 RT 01/RW 02",
  pickupVillage: "Weru Lor, Weru",
  pickupNotes: "",
  mapsLink: "",
});

function jpegFile(name = "celana.jpg"): File {
  return new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 1, 2, 3])], name, { type: "image/jpeg" });
}

describe("E2E lokal (demo store): customer -> admin -> selesai", () => {
  let repo: DemoRepo;
  beforeEach(async () => {
    repo = new DemoRepo(memoryStorage());
    await repo.adminSetup("password-admin-kuat");
  });

  it("alur lengkap sampai COMPLETED + history tercatat", async () => {
    const { order, token, duplicate } = await repo.submitOrder(baseInput("key-1"), [jpegFile()]);
    expect(duplicate).toBe(false);
    expect(order.orderNumber).toBe("FJ-00001");
    expect(order.status).toBe("PENDING");
    expect(order.images).toHaveLength(1);
    expect(token).toBeTruthy();

    // tracking: token salah = tidak ketemu (tidak membocorkan order lain)
    expect(await repo.trackOrder("FJ-00001", "token-salah")).toBeNull();
    expect(await repo.trackOrder("FJ-99999", token!)).toBeNull();
    const tracked = await repo.trackOrder("FJ-00001", token!);
    expect(tracked?.status).toBe("PENDING");

    // admin terima dengan harga + ongkos + estimasi
    let o = await repo.adminTransition(order.id, "ACCEPTED", {
      patch: { price: 30000, pickupFee: 2000, estimatedCompletion: "2026-12-30" },
    });
    expect(o.status).toBe("ACCEPTED");
    expect(o.price).toBe(30000);

    // GERBANG HARGA: belum boleh lanjut ke jemput/diterima sebelum customer setuju
    await expect(repo.adminTransition(order.id, "WAITING_FOR_PICKUP", {})).rejects.toThrow(/menyetujui harga/);
    await expect(repo.adminTransition(order.id, "ITEM_RECEIVED", {})).rejects.toThrow(/menyetujui harga/);

    const approved = await repo.customerRespondPrice("FJ-00001", token!, true);
    expect(approved.priceApproved).toBe(true);
    o = await repo.adminTransition(order.id, "WAITING_FOR_PICKUP", {});

    o = await repo.adminTransition(order.id, "ITEM_RECEIVED", {});
    o = await repo.adminTransition(order.id, "IN_PROGRESS", {});
    o = await repo.adminTransition(order.id, "READY", {});
    o = await repo.adminTransition(order.id, "SHIPPING", {});
    o = await repo.adminTransition(order.id, "COMPLETED", {});
    expect(o.status).toBe("COMPLETED");

    const final = await repo.trackOrder("FJ-00001", token!);
    expect(final?.status).toBe("COMPLETED");
    const statuses = final!.history.map((h) => h.toStatus);
    expect(statuses).toEqual([
      "PENDING", "ACCEPTED", "ACCEPTED", "WAITING_FOR_PICKUP",
      "ITEM_RECEIVED", "IN_PROGRESS", "READY", "SHIPPING", "COMPLETED",
    ]);

    // pembayaran + laporan
    await repo.adminRecordPayment(order.id, 32000, "Tunai");
    const payments = await repo.adminListPayments();
    expect(payments).toHaveLength(1);
    expect(payments[0].amount).toBe(32000);
  });

  it("submit dobel (idempotency) mengembalikan order yang sama", async () => {
    const a = await repo.submitOrder(baseInput("key-dobel"), []);
    const b = await repo.submitOrder(baseInput("key-dobel"), []);
    expect(b.duplicate).toBe(true);
    expect(b.order.orderNumber).toBe(a.order.orderNumber);
    expect(await repo.adminListOrders()).toHaveLength(1);
  });

  it("nomor order berurutan FJ-00001, FJ-00002", async () => {
    const a = await repo.submitOrder(baseInput("k1"), []);
    const b = await repo.submitOrder({ ...baseInput("k2"), pickupMethod: "antar", pickupAddress: "" }, []);
    expect(a.order.orderNumber).toBe("FJ-00001");
    expect(b.order.orderNumber).toBe("FJ-00002");
    expect(b.order.pickupFee).toBe(0);
  });

  it("penolakan wajib alasan & terlihat customer", async () => {
    const { order, token } = await repo.submitOrder(baseInput("k-reject"), []);
    await expect(repo.adminTransition(order.id, "REJECTED", {})).rejects.toThrow(/Alasan/);
    await repo.adminTransition(order.id, "REJECTED", { reason: "Kerusakan di luar layanan permak." });
    const t = await repo.trackOrder(order.orderNumber, token!);
    expect(t?.status).toBe("REJECTED");
    expect(t?.rejectionReason).toContain("di luar layanan");
  });

  it("pembatalan: PENDING langsung; setelah diterima perlu persetujuan admin", async () => {
    const a = await repo.submitOrder(baseInput("k-cancel-1"), []);
    const cancelled = await repo.customerRequestCancel(a.order.orderNumber, a.token!, "Berubah pikiran");
    expect(cancelled.status).toBe("CANCELLED");

    const b = await repo.submitOrder(baseInput("k-cancel-2"), []);
    await repo.adminTransition(b.order.id, "ACCEPTED", {
      patch: { price: 20000, pickupFee: 1000, estimatedCompletion: "2026-12-30" },
    });
    const req = await repo.customerRequestCancel(b.order.orderNumber, b.token!, "Tidak jadi");
    expect(req.status).toBe("ACCEPTED");
    expect(req.cancellationRequested).toBe(true);
    const done = await repo.adminTransition(b.order.id, "CANCELLED", { reason: "Disetujui admin." });
    expect(done.status).toBe("CANCELLED");
  });

  it("customer menolak harga -> permintaan pembatalan", async () => {
    const { order, token } = await repo.submitOrder(baseInput("k-decline"), []);
    await repo.adminTransition(order.id, "ACCEPTED", {
      patch: { price: 50000, pickupFee: 3000, estimatedCompletion: "2026-12-30" },
    });
    const res = await repo.customerRespondPrice(order.orderNumber, token!, false);
    expect(res.priceApproved).toBe(false);
    expect(res.cancellationRequested).toBe(true);
  });

  it("validasi server-side demo: WA invalid, alamat kosong, foto palsu, transisi ilegal", async () => {
    await expect(repo.submitOrder({ ...baseInput("x1"), whatsapp: "123" }, [])).rejects.toThrow(/WhatsApp/);
    await expect(repo.submitOrder({ ...baseInput("x2"), pickupAddress: "" }, [])).rejects.toThrow(/Alamat/);
    const fake = new File(["teks"], "x.jpg", { type: "image/jpeg" });
    await expect(repo.submitOrder(baseInput("x3"), [fake])).rejects.toThrow(/Format foto/);
    const { order } = await repo.submitOrder(baseInput("x4"), []);
    await expect(repo.adminTransition(order.id, "IN_PROGRESS", {})).rejects.toThrow(/tidak valid/);
    // terima tanpa harga ditolak
    await expect(repo.adminTransition(order.id, "ACCEPTED", {})).rejects.toThrow(/Harga/);
    // ongkos jemput di luar 1000-3000 ditolak
    await expect(repo.adminTransition(order.id, "ACCEPTED", {
      patch: { price: 20000, pickupFee: 10000, estimatedCompletion: "2026-12-30" },
    })).rejects.toThrow(/Ongkos jemput/);
  });

  it("admin: password salah ditolak, tanpa login tidak bisa akses", async () => {
    const fresh = new DemoRepo(memoryStorage());
    await expect(fresh.adminListOrders()).rejects.toThrow(/login/i);
    await fresh.adminSetup("password-pertama");
    await fresh.adminSignOut();
    await expect(fresh.adminSignIn("", "salah-password")).rejects.toThrow(/salah/i);
    await fresh.adminSignIn("", "password-pertama");
    expect(await fresh.adminIsSignedIn()).toBe(true);
  });

  it("CRUD layanan/portfolio/ulasan/settings", async () => {
    const services = await repo.listServices();
    expect(services.length).toBe(6);
    await repo.adminSaveService({ ...services[0], priceFrom: 15000 });
    expect((await repo.listServices())[0].priceFrom).toBe(15000);
    await repo.adminDeleteService(services[0].id);
    expect(await repo.listServices()).toHaveLength(5);

    const pf = await repo.listPortfolio();
    expect(pf.every((p) => p.isIllustration)).toBe(true);
    await repo.adminSavePortfolio({ ...pf[0], imageUrl: "data:image/jpeg;base64,x", isIllustration: false });
    expect((await repo.listPortfolio())[0].isIllustration).toBe(false);

    expect(await repo.listApprovedReviews()).toHaveLength(0);
    await repo.adminSaveReview({
      id: "new-1", customerName: "Budi", rating: 5, body: "Rapi!",
      approved: false, createdAt: new Date().toISOString(),
    });
    expect(await repo.listApprovedReviews()).toHaveLength(0); // belum dimoderasi
    const rv = (await repo.adminListReviews())[0];
    await repo.adminSaveReview({ ...rv, approved: true });
    expect(await repo.listApprovedReviews()).toHaveLength(1);

    const st = await repo.getSettings();
    await repo.adminSaveSettings({ ...st, announcement: "Libur Jumat" });
    expect((await repo.getSettings()).announcement).toBe("Libur Jumat");
  });
});

describe("gerbang persetujuan harga (anti-deadlock)", () => {
  it("order terlanjur WAITING tapi harga berubah: customer tetap bisa setuju, admin bisa mundur", async () => {
    const repo = new DemoRepo(memoryStorage());
    await repo.adminSetup("password-admin-kuat");
    const { order, token } = await repo.submitOrder(baseInput("key-gate"), []);
    await repo.adminTransition(order.id, "ACCEPTED", {
      patch: { price: 30000, pickupFee: 2000, estimatedCompletion: "2026-12-30" },
    });
    await repo.customerRespondPrice(order.orderNumber, token!, true);
    await repo.adminTransition(order.id, "WAITING_FOR_PICKUP", {});
    // harga diubah -> persetujuan gugur saat order sudah WAITING
    const changed = await repo.adminUpdateOrder(order.id, { price: 35000 });
    expect(changed.priceApproved).toBeNull();
    // tidak bisa lanjut, tapi customer tetap bisa menyetujui dari WAITING
    await expect(repo.adminTransition(order.id, "ITEM_RECEIVED", {})).rejects.toThrow(/menyetujui harga/);
    const reapproved = await repo.customerRespondPrice(order.orderNumber, token!, true);
    expect(reapproved.priceApproved).toBe(true);
    const received = await repo.adminTransition(order.id, "ITEM_RECEIVED", {});
    expect(received.status).toBe("ITEM_RECEIVED");
  });
});
