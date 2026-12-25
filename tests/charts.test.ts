import { describe, expect, it } from "vitest";
import {
  jakartaDateKey,
  ordersByStatusGroup,
  ordersLast7Days,
  revenueLast7Days,
} from "@/lib/charts";
import type { OrderStatus } from "@/lib/core";

const at = (createdAt: string) => ({ createdAt });
const st = (status: OrderStatus) => ({ status });

describe("jakartaDateKey", () => {
  it("memakai batas hari Asia/Jakarta, bukan UTC", () => {
    // 2026-12-24T17:30Z = 25 Des 00.30 WIB.
    expect(jakartaDateKey("2026-12-24T17:30:00.000Z")).toBe("2026-12-25");
    // 2026-12-24T16:30Z = 24 Des 23.30 WIB.
    expect(jakartaDateKey("2026-12-24T16:30:00.000Z")).toBe("2026-12-24");
  });
  it("timestamp tidak valid menghasilkan string kosong", () => {
    expect(jakartaDateKey("bukan-tanggal")).toBe("");
  });
});

describe("ordersLast7Days", () => {
  const now = new Date("2026-12-25T03:00:00.000Z"); // 25 Des 10.00 WIB

  it("selalu 7 hari berurutan termasuk hari kosong", () => {
    const days = ordersLast7Days([], now);
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.key)).toEqual([
      "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22",
      "2026-12-23", "2026-12-24", "2026-12-25",
    ]);
    expect(days.every((d) => d.count === 0)).toBe(true);
    expect(days[6].isToday).toBe(true);
    expect(days[6].dayLabel.length).toBeGreaterThan(0);
  });

  it("menghitung order per hari Jakarta dan mengabaikan yang di luar rentang", () => {
    const days = ordersLast7Days(
      [
        at("2026-12-25T01:00:00.000Z"), // hari ini WIB
        at("2026-12-24T17:30:00.000Z"), // sudah 25 Des WIB
        at("2026-12-24T10:00:00.000Z"), // 24 Des WIB
        at("2026-12-19T05:00:00.000Z"), // hari pertama rentang
        at("2026-12-10T05:00:00.000Z"), // di luar rentang
      ],
      now
    );
    expect(days.map((d) => d.count)).toEqual([1, 0, 0, 0, 0, 1, 2]);
  });
});

describe("ordersByStatusGroup", () => {
  it("mengelompokkan semua status tanpa ada yang hilang", () => {
    const groups = ordersByStatusGroup([
      st("PENDING"), st("PENDING"), st("ACCEPTED"), st("WAITING_FOR_PICKUP"),
      st("IN_PROGRESS"), st("READY"), st("SHIPPING"), st("COMPLETED"),
      st("REJECTED"), st("CANCELLED"),
    ]);
    expect(groups.map((g) => g.count)).toEqual([2, 2, 1, 2, 1, 2]);
    expect(groups.reduce((a, g) => a + g.count, 0)).toBe(10);
  });
  it("data kosong menghasilkan semua nol", () => {
    expect(ordersByStatusGroup([]).every((g) => g.count === 0)).toBe(true);
  });
});

describe("revenueLast7Days", () => {
  it("menjumlahkan hanya pembayaran 7 hari terakhir (Jakarta)", () => {
    const now = new Date("2026-12-25T03:00:00.000Z");
    const total = revenueLast7Days(
      [
        { amount: 50000, createdAt: "2026-12-25T01:00:00.000Z" },
        { amount: 30000, createdAt: "2026-12-19T05:00:00.000Z" },
        { amount: 99999, createdAt: "2026-12-01T05:00:00.000Z" },
      ],
      now
    );
    expect(total).toBe(80000);
  });
});
