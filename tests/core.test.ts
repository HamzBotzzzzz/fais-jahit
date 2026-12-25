import { describe, expect, it } from "vitest";
import {
  canTransition, customerCancelMode, validateAcceptance,
} from "@/lib/core";
import { normalizeWhatsapp, sniffImageKind, validateImageFile } from "@/lib/validate";
import { formatIDR, waLink } from "@/lib/format";

describe("validasi WhatsApp Indonesia", () => {
  it("menerima format 08, +62, 62, dengan spasi/strip", () => {
    expect(normalizeWhatsapp("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsapp("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizeWhatsapp("6288214989352")).toBe("6288214989352");
    expect(normalizeWhatsapp("81234567890")).toBe("6281234567890");
  });
  it("menolak nomor tidak valid", () => {
    expect(normalizeWhatsapp("12345")).toBeNull();
    expect(normalizeWhatsapp("0215551234")).toBeNull(); // telepon rumah
    expect(normalizeWhatsapp("")).toBeNull();
    expect(normalizeWhatsapp("0812")).toBeNull();
  });
});

describe("transisi status", () => {
  it("mengizinkan jalur utama", () => {
    expect(canTransition("PENDING", "ACCEPTED")).toBe(true);
    expect(canTransition("ACCEPTED", "WAITING_FOR_PICKUP")).toBe(true);
    expect(canTransition("WAITING_FOR_DROPOFF", "ITEM_RECEIVED")).toBe(true);
    expect(canTransition("ITEM_RECEIVED", "IN_PROGRESS")).toBe(true);
    expect(canTransition("IN_PROGRESS", "READY")).toBe(true);
    expect(canTransition("READY", "SHIPPING")).toBe(true);
    expect(canTransition("SHIPPING", "COMPLETED")).toBe(true);
    expect(canTransition("READY", "COMPLETED")).toBe(true);
  });
  it("menolak lompatan & transisi dari status akhir", () => {
    expect(canTransition("PENDING", "IN_PROGRESS")).toBe(false);
    expect(canTransition("PENDING", "COMPLETED")).toBe(false);
    expect(canTransition("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransition("REJECTED", "ACCEPTED")).toBe(false);
    expect(canTransition("CANCELLED", "PENDING")).toBe(false);
    expect(canTransition("READY", "CANCELLED")).toBe(false);
  });
});

describe("aturan pembatalan customer", () => {
  it("PENDING langsung, proses perlu persetujuan, selesai dilarang", () => {
    expect(customerCancelMode("PENDING")).toBe("direct");
    expect(customerCancelMode("ACCEPTED")).toBe("request");
    expect(customerCancelMode("IN_PROGRESS")).toBe("request");
    expect(customerCancelMode("READY")).toBe("forbidden");
    expect(customerCancelMode("COMPLETED")).toBe("forbidden");
  });
});

describe("validasi penerimaan order (harga & ongkos jemput)", () => {
  const jemput = { pickupMethod: "jemput" as const };
  const antar = { pickupMethod: "antar" as const };
  it("jemput: ongkos harus 1000–3000", () => {
    expect(validateAcceptance(jemput, 25000, 2000, "2026-12-30")).toBeNull();
    expect(validateAcceptance(jemput, 25000, 500, "2026-12-30")).not.toBeNull();
    expect(validateAcceptance(jemput, 25000, 5000, "2026-12-30")).not.toBeNull();
    expect(validateAcceptance(jemput, 25000, null, "2026-12-30")).not.toBeNull();
  });
  it("antar sendiri: ongkos harus 0", () => {
    expect(validateAcceptance(antar, 25000, 0, "2026-12-30")).toBeNull();
    expect(validateAcceptance(antar, 25000, 2000, "2026-12-30")).not.toBeNull();
  });
  it("harga & estimasi wajib", () => {
    expect(validateAcceptance(jemput, null, 2000, "2026-12-30")).not.toBeNull();
    expect(validateAcceptance(jemput, 0, 2000, "2026-12-30")).not.toBeNull();
    expect(validateAcceptance(jemput, 25000, 2000, null)).not.toBeNull();
  });
});

describe("magic bytes foto", () => {
  it("mengenali JPEG/PNG/WebP asli", () => {
    expect(sniffImageKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniffImageKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    const webp = new Uint8Array(12);
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(sniffImageKind(webp)).toBe("webp");
  });
  it("menolak file palsu (MIME bohong)", async () => {
    expect(sniffImageKind(new TextEncoder().encode("<?php evil"))).toBeNull();
    const fake = new File(["bukan gambar"], "foto.jpg", { type: "image/jpeg" });
    const v = await validateImageFile(fake);
    expect("error" in v).toBe(true);
  });
  it("menolak foto > 5MB", async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" });
    const v = await validateImageFile(big);
    expect("error" in v).toBe(true);
  });
});

describe("format", () => {
  it("IDR", () => {
    expect(formatIDR(25000)).toBe("Rp25.000");
    expect(formatIDR(0)).toBe("Rp0");
    expect(formatIDR(null)).toBe("Belum ditentukan admin");
  });
  it("wa.me ter-encode", () => {
    expect(waLink("6288214989352", "Halo, order FJ-00001?")).toBe(
      "https://wa.me/6288214989352?text=Halo%2C%20order%20FJ-00001%3F"
    );
  });
});
