// Agregasi chart dashboard admin — fungsi murni dari data real orders/payments.
// Batas hari memakai Asia/Jakarta, bukan timezone perangkat admin.

import type { Order, OrderStatus, Payment } from "./core";

export interface DayBucket {
  /** Kunci tanggal Asia/Jakarta, format YYYY-MM-DD. */
  key: string;
  /** Label hari singkat bahasa Indonesia, mis. "Sen". */
  dayLabel: string;
  /** Label tanggal singkat, mis. "25 Des". */
  dateLabel: string;
  count: number;
  isToday: boolean;
}

export interface StatusGroup {
  label: string;
  statuses: OrderStatus[];
  count: number;
}

/** Kunci tanggal (YYYY-MM-DD) sebuah timestamp menurut Asia/Jakarta. */
export function jakartaDateKey(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function shiftKey(key: string, deltaDays: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function labelsFor(key: string): { dayLabel: string; dateLabel: string } {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    timeZone: "UTC",
  }).format(dt);
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dt);
  return { dayLabel, dateLabel };
}

/**
 * Order masuk per hari untuk 7 hari terakhir (termasuk hari ini, Asia/Jakarta).
 * Hari tanpa order tetap muncul dengan count 0.
 */
export function ordersLast7Days(
  orders: Pick<Order, "createdAt">[],
  now: Date = new Date()
): DayBucket[] {
  const todayKey = jakartaDateKey(now);
  const counts = new Map<string, number>();
  for (const o of orders) {
    const k = jakartaDateKey(o.createdAt);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return Array.from({ length: 7 }, (_, i) => {
    const key = shiftKey(todayKey, i - 6);
    return {
      key,
      ...labelsFor(key),
      count: counts.get(key) ?? 0,
      isToday: key === todayKey,
    };
  });
}

const STATUS_GROUPS: { label: string; statuses: OrderStatus[] }[] = [
  { label: "Menunggu", statuses: ["PENDING"] },
  {
    label: "Diterima",
    statuses: ["ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF"],
  },
  { label: "Dikerjakan", statuses: ["ITEM_RECEIVED", "IN_PROGRESS"] },
  { label: "Siap / Dikirim", statuses: ["READY", "SHIPPING"] },
  { label: "Selesai", statuses: ["COMPLETED"] },
  { label: "Ditolak / Batal", statuses: ["REJECTED", "CANCELLED"] },
];

/** Ringkasan jumlah order per kelompok status (semua status terwakili). */
export function ordersByStatusGroup(
  orders: Pick<Order, "status">[]
): StatusGroup[] {
  return STATUS_GROUPS.map((g) => ({
    ...g,
    count: orders.filter((o) => g.statuses.includes(o.status)).length,
  }));
}

/** Total pendapatan tercatat dari payments pada 7 hari terakhir (Asia/Jakarta). */
export function revenueLast7Days(
  payments: Pick<Payment, "amount" | "createdAt">[],
  now: Date = new Date()
): number {
  const todayKey = jakartaDateKey(now);
  const fromKey = shiftKey(todayKey, -6);
  return payments
    .filter((p) => {
      const k = jakartaDateKey(p.createdAt);
      return k >= fromKey && k <= todayKey;
    })
    .reduce((a, p) => a + p.amount, 0);
}
