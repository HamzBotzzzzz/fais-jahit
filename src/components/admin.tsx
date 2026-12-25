"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3, ClipboardList, Images, LayoutDashboard, LogOut, MapPin, MessageCircle,
  Plus, Settings as SettingsIcon, Shirt, Star, Trash2, Users,
} from "lucide-react";
import {
  BUSINESS, ORDER_STATUSES, STATUS_LABELS, allowedAdminTransitions, waitingPriceApproval,
  type BusinessSettings, type Order, type OrderStatus, type Payment,
  type PortfolioItem, type Review, type Service,
} from "@/lib/core";
import { formatDate, formatDateTime, formatIDR, uuid, waLink } from "@/lib/format";
import { ordersByStatusGroup, ordersLast7Days, revenueLast7Days } from "@/lib/charts";
import { getRepo, isSupabaseMode, type Repo } from "@/lib/repo";
import { ConfirmDialog, EmptyState, Modal, StatusBadge } from "./ui";

type Tab = "dashboard" | "orders" | "services" | "portfolio" | "customers" | "reviews" | "reports" | "settings";

export function AdminApp() {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [orders, setOrders] = useState<Order[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const r = await getRepo();
      setRepo(r);
      setNeedsSetup(await r.adminNeedsSetup());
      setSignedIn(await r.adminIsSignedIn());
    })();
  }, []);

  const refresh = useCallback(async () => {
    if (!repo) return;
    try {
      const [o, s, p, rv, pay, st] = await Promise.all([
        repo.adminListOrders(), repo.listServices(), repo.listPortfolio(),
        repo.adminListReviews(), repo.adminListPayments(), repo.getSettings(),
      ]);
      setOrders(o); setServices(s); setPortfolio(p); setReviews(rv); setPayments(pay); setSettings(st);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data admin.");
    }
  }, [repo]);

  useEffect(() => { if (signedIn) void refresh(); }, [signedIn, refresh]);

  if (!repo || signedIn === null)
    return <section className="section"><div className="wrap"><p className="eyebrow">Panel Admin</p><h1 style={{fontSize:42,margin:"10px 0"}}>FAIS JAHIT</h1><p>Memuat panel admin…</p></div></section>;

  if (!signedIn)
    return (
      <AdminLogin repo={repo} needsSetup={needsSetup}
        onDone={async () => { setNeedsSetup(false); setSignedIn(true); }} />
    );

  const tabs: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "orders", label: "Order", icon: ClipboardList },
    { id: "services", label: "Layanan", icon: Shirt },
    { id: "portfolio", label: "Portfolio", icon: Images },
    { id: "customers", label: "Customer", icon: Users },
    { id: "reviews", label: "Ulasan", icon: Star },
    { id: "reports", label: "Laporan", icon: BarChart3 },
    { id: "settings", label: "Pengaturan", icon: SettingsIcon },
  ];

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <div className="admin-brand">
          <p className="eyebrow">Panel Admin</p>
          <h1>FAIS JAHIT</h1>
        </div>
        <nav aria-label="Menu admin">
          {tabs.map((t) => (
            <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
              <t.icon size={17} /> {t.label}
            </button>
          ))}
          <button className="logout" onClick={async () => { await repo.adminSignOut(); setSignedIn(false); }}>
            <LogOut size={17} /> Keluar
          </button>
        </nav>
        <p className="admin-conn">
          {isSupabaseMode() ? "Terhubung ke Supabase." : "Mode demo lokal — data hanya di perangkat ini."}
        </p>
      </aside>
      <div className="admin-main">
        {error && <div className="alert" role="alert">{error}</div>}
        {tab === "dashboard" && <Dashboard orders={orders} payments={payments} goOrders={() => setTab("orders")} />}
        {tab === "orders" && <OrdersTab repo={repo} orders={orders} refresh={refresh} />}
        {tab === "services" && <ServicesTab repo={repo} services={services} refresh={refresh} />}
        {tab === "portfolio" && <PortfolioTab repo={repo} portfolio={portfolio} refresh={refresh} />}
        {tab === "customers" && <CustomersTab orders={orders} />}
        {tab === "reviews" && <ReviewsTab repo={repo} reviews={reviews} refresh={refresh} />}
        {tab === "reports" && <ReportsTab orders={orders} payments={payments} />}
        {tab === "settings" && settings && <SettingsTab repo={repo} settings={settings} refresh={refresh} />}
      </div>
    </div>
  );
}

function AdminLogin({ repo, needsSetup, onDone }: { repo: Repo; needsSetup: boolean; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const supabase = isSupabaseMode();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      if (needsSetup && !supabase) {
        if (password !== confirm) throw new Error("Konfirmasi password tidak sama.");
        await repo.adminSetup(password);
      } else {
        await repo.adminSignIn(email, password);
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
    } finally { setBusy(false); }
  }

  return (
    <section className="section">
      <div className="wrap" style={{ maxWidth: 460 }}>
        <p className="eyebrow">Panel Admin</p>
        <h1 style={{ fontSize: 42, margin: "10px 0 8px" }}>
          {needsSetup && !supabase ? "Buat password admin" : "Masuk sebagai admin"}
        </h1>
        <p style={{ color: "var(--ink-soft)" }}>
          {supabase
            ? "Login dengan akun Supabase Auth yang sudah diberi role admin."
            : needsSetup
              ? "Mode demo lokal: buat password admin untuk perangkat ini (min. 8 karakter). Tidak ada password bawaan."
              : "Mode demo lokal: masuk dengan password admin perangkat ini."}
        </p>
        <form className="form-card" style={{ marginTop: 22 }} onSubmit={submit}>
          {error && <div className="alert" role="alert">{error}</div>}
          {supabase && (
            <div className="field">
              <label htmlFor="email">Email admin</label>
              <input id="email" type="email" className="input" value={email} required
                     onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
          )}
          <div className="field">
            <label htmlFor="pw">Password</label>
            <input id="pw" type="password" className="input" value={password} required
                   onChange={(e) => setPassword(e.target.value)}
                   autoComplete={needsSetup ? "new-password" : "current-password"} />
          </div>
          {needsSetup && !supabase && (
            <div className="field">
              <label htmlFor="pw2">Ulangi password</label>
              <input id="pw2" type="password" className="input" value={confirm} required
                     onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            </div>
          )}
          <button className="btn" style={{ width: "100%" }} disabled={busy}>
            {busy ? <span className="spinner" /> : needsSetup && !supabase ? "Buat password & masuk" : "Masuk"}
          </button>
        </form>
      </div>
    </section>
  );
}

function Dashboard({ orders, payments, goOrders }: { orders: Order[]; payments: Payment[]; goOrders: () => void }) {
  const count = (s: OrderStatus) => orders.filter((o) => o.status === s).length;
  const revenue = payments.reduce((a, p) => a + p.amount, 0);
  const stats = [
    { l: "Total order", v: orders.length },
    { l: "Menunggu", v: count("PENDING") },
    { l: "Diterima", v: count("ACCEPTED") },
    { l: "Dikerjakan", v: count("IN_PROGRESS") },
    { l: "Siap", v: count("READY") },
    { l: "Dikirim", v: count("SHIPPING") },
    { l: "Selesai", v: count("COMPLETED") },
    { l: "Pendapatan", v: formatIDR(revenue) },
  ];
  return (
    <>
      <h2 className="admin-title">Dashboard</h2>
      <p className="admin-sub">Ringkasan order FAIS JAHIT hari ini. Semua angka dari data asli.</p>
      <div className="stat-grid">
        {stats.map((s) => (
          <div className="stat" key={s.l}>
            <div className={typeof s.v === "string" ? "v money" : "v"}>{s.v}</div>
            <div className="l">{s.l}</div>
          </div>
        ))}
      </div>
      <DashboardCharts orders={orders} payments={payments} />
      <h3 style={{ fontSize: 26, margin: "34px 0 14px" }}>Order terbaru</h3>
      {orders.length === 0 ? (
        <EmptyState title="Belum ada order" body="Order customer yang masuk akan tampil di sini." />
      ) : (
        <div className="item-list two">
          {orders.slice(0, 8).map((o) => (
            <article className="item-card" key={o.id}>
              <div className="top">
                <div>
                  <div className="title">{o.orderNumber} — {o.customerName}</div>
                  <div className="sub">{o.clothingType} · {o.alterationType}</div>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <dl className="meta">
                <div><dt>Masuk</dt><dd>{formatDate(o.createdAt)}</dd></div>
                <div><dt>Total</dt><dd>{o.price === null ? "Belum ditentukan" : formatIDR(o.price + (o.pickupFee ?? 0))}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      )}
      <button className="btn" style={{ marginTop: 20, width: "100%" }} onClick={goOrders}>Lihat semua order</button>
    </>
  );
}

function DashboardCharts({ orders, payments }: { orders: Order[]; payments: Payment[] }) {
  const days = ordersLast7Days(orders);
  const groups = ordersByStatusGroup(orders);
  const maxDay = Math.max(1, ...days.map((d) => d.count));
  const maxGroup = Math.max(1, ...groups.map((g) => g.count));
  const weekRevenue = revenueLast7Days(payments);
  const W = 320, H = 176, base = 140, top = 22, slot = W / 7, barW = 26;
  const summary = days.map((d) => `${d.dayLabel} ${d.dateLabel}: ${d.count} order`).join("; ");
  return (
    <div className="chart-grid">
      <section className="chart-card" aria-labelledby="chart-7hari">
        <h3 id="chart-7hari">Order masuk — 7 hari terakhir</h3>
        <p className="sub">Dihitung dari tanggal order masuk (WIB). Hari ini ditandai hitam.</p>
        <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img"
             aria-label={`Grafik batang order masuk 7 hari terakhir. ${summary}.`}>
          {[0.5, 1].map((f) => (
            <line key={f} x1={0} x2={W} y1={base - (base - top) * f} y2={base - (base - top) * f}
                  stroke="var(--line-soft)" strokeWidth={1} />
          ))}
          {days.map((d, i) => {
            const h = (d.count / maxDay) * (base - top);
            const x = i * slot + (slot - barW) / 2;
            return (
              <g key={d.key}>
                <rect x={x} y={base - h} width={barW} height={Math.max(h, d.count > 0 ? 3 : 0)}
                      fill={d.isToday ? "var(--black)" : "var(--blue)"} />
                <text x={x + barW / 2} y={base - h - 6} textAnchor="middle"
                      fontSize={13} fontWeight={700} fill="var(--black)">{d.count}</text>
                <text x={x + barW / 2} y={base + 18} textAnchor="middle"
                      fontSize={11.5} fontWeight={d.isToday ? 700 : 500}
                      fill={d.isToday ? "var(--black)" : "var(--muted)"}>{d.dayLabel}</text>
                <text x={x + barW / 2} y={base + 33} textAnchor="middle"
                      fontSize={10} fill="var(--muted)">{d.dateLabel}</text>
              </g>
            );
          })}
          <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line)" strokeWidth={1.5} />
        </svg>
        {orders.length === 0 && (
          <p className="chart-empty">Belum ada order — grafik akan terisi otomatis saat order pertama masuk.</p>
        )}
        <p className="chart-foot">
          Pendapatan tercatat 7 hari terakhir: <strong>{formatIDR(weekRevenue)}</strong>
          {payments.length === 0 ? " (belum ada pembayaran tercatat)" : ` dari ${payments.length} pembayaran tercatat.`}
        </p>
      </section>
      <section className="chart-card" aria-labelledby="chart-status">
        <h3 id="chart-status">Order per status</h3>
        <p className="sub">Ringkasan semua order yang pernah masuk, dikelompokkan per tahap.</p>
        <ul className="status-bars">
          {groups.map((g) => (
            <li key={g.label}>
              <div className="row"><span>{g.label}</span><span className="n">{g.count}</span></div>
              <div className="track" role="img" aria-label={`${g.label}: ${g.count} order`}>
                <div className="fill" style={{ width: `${(g.count / maxGroup) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
        {orders.length === 0 && (
          <p className="chart-empty">Belum ada order — grafik akan terisi otomatis saat order pertama masuk.</p>
        )}
      </section>
    </div>
  );
}

function OrdersTab({ repo, orders, refresh }: { repo: Repo; orders: Order[]; refresh: () => Promise<void> }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("ALL");
  const [date, setDate] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => orders.filter((o) => {
    if (status !== "ALL" && o.status !== status) return false;
    if (date && !o.createdAt.startsWith(date)) return false;
    const hay = `${o.orderNumber} ${o.customerName} ${o.whatsapp}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  }), [orders, q, status, date]);

  const selected = orders.find((o) => o.id === selectedId) ?? null;

  return (
    <>
      <h2 className="admin-title">Order</h2>
      <p className="admin-sub">Ketuk Detail untuk menerima order, menentukan harga, dan mengubah status.</p>
      <div className="toolbar">
        <input className="input" placeholder="Cari nomor order / nama / WhatsApp…" value={q}
               onChange={(e) => setQ(e.target.value)} aria-label="Cari order" />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
          <option value="ALL">Semua status</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Filter tanggal masuk" />
      </div>
      {filtered.length === 0 ? (
        <EmptyState title="Tidak ada order" body="Tidak ada order yang cocok dengan pencarian/filter ini." />
      ) : (
        <div className="item-list two">
          {filtered.map((o) => (
            <article className="item-card" key={o.id}>
              <div className="top">
                <div>
                  <div className="title">{o.orderNumber} — {o.customerName}</div>
                  <div className="sub">+{o.whatsapp} · masuk {formatDate(o.createdAt)}</div>
                </div>
                <StatusBadge status={o.status} />
              </div>
              {o.cancellationRequested && (
                <p style={{ color: "var(--danger)", fontWeight: 700, margin: "10px 0 0" }}>Customer minta batal</p>
              )}
              <dl className="meta">
                <div><dt>Pakaian</dt><dd>{o.clothingType} ×{o.quantity}</dd></div>
                <div><dt>Perbaikan</dt><dd>{o.alterationType}</dd></div>
                <div><dt>Metode</dt><dd>{o.pickupMethod === "jemput" ? "Dijemput" : "Antar sendiri"}</dd></div>
                <div><dt>Total</dt><dd>{o.price === null ? "Belum ditentukan" : formatIDR(o.price + (o.pickupFee ?? 0))}</dd></div>
              </dl>
              <div className="actions">
                <button className="btn" onClick={() => setSelectedId(o.id)}>Detail order</button>
              </div>
            </article>
          ))}
        </div>
      )}
      {selected && (
        <OrderDetail repo={repo} order={selected} refresh={refresh} onClose={() => setSelectedId(null)} />
      )}
    </>
  );
}

const ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  ACCEPTED: "Terima order / kembalikan ke Diterima",
  REJECTED: "Tolak order",
  WAITING_FOR_PICKUP: "Jadwalkan penjemputan",
  WAITING_FOR_DROPOFF: "Menunggu diantar",
  ITEM_RECEIVED: "Pakaian sudah diterima",
  IN_PROGRESS: "Mulai kerjakan",
  READY: "Tandai selesai / siap",
  SHIPPING: "Kirim kembali",
  COMPLETED: "Selesaikan order",
  CANCELLED: "Batalkan order",
};

function OrderDetail({ repo, order, refresh, onClose }: {
  repo: Repo; order: Order; refresh: () => Promise<void>; onClose: () => void;
}) {
  const [price, setPrice] = useState(order.price?.toString() ?? "");
  const [fee, setFee] = useState(order.pickupFee?.toString() ?? (order.pickupMethod === "antar" ? "0" : ""));
  const [estimate, setEstimate] = useState(order.estimatedCompletion ?? "");
  const [note, setNote] = useState(order.adminNoteVisible);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Tunai");

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError("");
    try { await fn(); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Gagal."); }
    finally { setBusy(false); }
  }

  const patch = () => ({
    price: price === "" ? null : Number(price),
    pickupFee: fee === "" ? null : Number(fee),
    estimatedCompletion: estimate || null,
    adminNoteVisible: note,
  });

  return (
    <Modal title={`${order.orderNumber} — ${order.customerName}`} onClose={onClose}>
      {error && <div className="alert" role="alert">{error}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <StatusBadge status={order.status} />
        {order.priceApproved === true && <span className="badge badge-active">Harga disetujui customer</span>}
        {order.priceApproved === false && <span className="badge badge-bad">Harga ditolak customer</span>}
        {order.paid && <span className="badge badge-done">Sudah dibayar</span>}
      </div>
      <dl className="kv">
        <dt>WhatsApp</dt><dd>+{order.whatsapp}</dd>
        <dt>Pakaian</dt><dd>{order.clothingType} × {order.quantity} — {order.alterationType}</dd>
        <dt>Deskripsi</dt><dd>{order.description || "-"}</dd>
        <dt>Metode</dt><dd>{order.pickupMethod === "jemput" ? "Jemput ke rumah" : "Antar sendiri ke workshop"}</dd>
        {order.pickupMethod === "jemput" && (
          <>
            <dt>Alamat jemput</dt>
            <dd>{order.pickupAddress}, {order.pickupVillage}{order.pickupNotes ? ` (${order.pickupNotes})` : ""}</dd>
          </>
        )}
        <dt>Masuk</dt><dd>{formatDateTime(order.createdAt)}</dd>
      </dl>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "16px 0" }}>
        <a className="btn btn-blue btn-sm" target="_blank" rel="noreferrer"
           href={waLink(order.whatsapp, `Halo ${order.customerName}, ini FAIS JAHIT soal order ${order.orderNumber}.`)}>
          <MessageCircle size={15} /> Chat customer
        </a>
        {order.pickupMethod === "jemput" && (
          <a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer"
             href={order.mapsLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.pickupAddress}, ${order.pickupVillage}`)}`}>
            <MapPin size={15} /> Buka lokasi jemput
          </a>
        )}
      </div>

      {order.images.length > 0 && (
        <div className="thumbs" style={{ marginBottom: 18 }}>
          {order.images.map((img, i) => {
            const src = img.dataUrl ?? img.signedUrl;
            return src ? (
              <a className="thumb" key={img.id} href={src} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`Foto order ${i + 1}`} />
              </a>
            ) : (
              <div className="thumb" key={img.id} style={{ display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--muted)", padding: 8, textAlign: "center" }}>
                {img.name}
              </div>
            );
          })}
        </div>
      )}

      <hr className="rule" style={{ margin: "20px 0" }} />
      <h3 style={{ fontSize: 22, marginBottom: 14 }}>Harga &amp; estimasi</h3>
      <div className="form-grid-2">
        <div className="field">
          <label htmlFor="price">Harga final perbaikan (Rp)</label>
          <input id="price" type="number" min={0} className="input" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="fee">Ongkos jemput (Rp){order.pickupMethod === "jemput" ? " — 1.000–3.000" : " — antar sendiri = 0"}</label>
          <input id="fee" type="number" min={0} className="input" value={fee} onChange={(e) => setFee(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="est">Estimasi selesai</label>
          <input id="est" type="date" className="input" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="note">Catatan untuk customer</label>
          <input id="note" className="input" value={note} onChange={(e) => setNote(e.target.value)}
                 placeholder="Terlihat di halaman pelacakan" />
        </div>
      </div>
      <button className="btn btn-ghost btn-sm" disabled={busy}
              onClick={() => run(() => repo.adminUpdateOrder(order.id, patch()))}>
        Simpan harga &amp; catatan
      </button>

      <hr className="rule" style={{ margin: "20px 0" }} />
      <h3 style={{ fontSize: 22, marginBottom: 6 }}>Ubah status</h3>
      <p style={{ color: "var(--muted)", fontSize: 13.5, marginTop: 0 }}>
        {order.status === "PENDING"
          ? "Isi harga, ongkos jemput, dan estimasi di atas, lalu terima order. Customer harus menyetujui harga sebelum pengerjaan."
          : "Hanya transisi yang sah yang ditampilkan."}
      </p>
      {waitingPriceApproval(order) && (
        <div className="alert" role="status" style={{ fontSize: 16, lineHeight: 1.5 }}>
          <strong>⏳ MENUNGGU CUSTOMER MENYETUJUI HARGA {formatIDR((order.price ?? 0) + (order.pickupFee ?? 0))}.</strong>
          <br />
          Order belum bisa lanjut. Customer harus menekan “Ya, saya setuju harga ini” di halaman
          Lacak. Setelah setuju, tombol langkah berikutnya muncul sendiri.
          <div style={{ marginTop: 10 }}>
            <a className="btn btn-blue btn-sm" target="_blank" rel="noreferrer"
               href={waLink(order.whatsapp, `Halo ${order.customerName}, ini FAIS JAHIT. Order ${order.orderNumber} totalnya ${formatIDR((order.price ?? 0) + (order.pickupFee ?? 0))}. Mohon buka halaman Lacak lalu tekan “Ya, saya setuju harga ini” supaya bisa kami kerjakan. Terima kasih.`)}>
              <MessageCircle size={15} /> Chat customer via WhatsApp
            </a>
          </div>
        </div>
      )}
      <div className="field">
        <label htmlFor="reason">Alasan (wajib untuk tolak/batal)</label>
        <input id="reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {allowedAdminTransitions(order).map((to) => (
          <button key={to} disabled={busy}
                  className={`btn btn-sm ${to === "REJECTED" || to === "CANCELLED" ? "btn-danger" : ""}`}
                  onClick={() => run(() => repo.adminTransition(order.id, to, { reason, patch: patch() }))}>
            {ACTION_LABELS[to] ?? STATUS_LABELS[to]}
          </button>
        ))}
        {allowedAdminTransitions(order).length === 0 && !waitingPriceApproval(order) && (
          <p style={{ color: "var(--muted)" }}>Order sudah berstatus akhir.</p>
        )}
      </div>
      {order.cancellationRequested && order.status !== "CANCELLED" && (
        <div className="alert" style={{ marginTop: 16 }}>
          Customer meminta pembatalan. Setujui lewat tombol “Batalkan order” (isi alasan),
          atau tolak permintaan ini.
          <div style={{ marginTop: 10 }}>
            <button className="btn btn-ghost btn-sm" disabled={busy}
                    onClick={() => run(() => repo.adminDismissCancelRequest(order.id))}>
              Tolak permintaan batal — lanjutkan order
            </button>
          </div>
        </div>
      )}

      <hr className="rule" style={{ margin: "20px 0" }} />
      <h3 style={{ fontSize: 22, marginBottom: 12 }}>Pembayaran</h3>
      <div className="pay-row">
        <input className="input" type="number" min={0} placeholder="Jumlah (Rp)"
               value={payAmount} onChange={(e) => setPayAmount(e.target.value)} aria-label="Jumlah pembayaran" />
        <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} aria-label="Metode pembayaran">
          <option>Tunai</option><option>Transfer</option><option>E-wallet</option><option>QRIS</option>
        </select>
        <button className="btn btn-sm" disabled={busy || !payAmount}
                onClick={() => run(async () => { await repo.adminRecordPayment(order.id, Number(payAmount), payMethod); setPayAmount(""); })}>
          Catat pembayaran
        </button>
      </div>

      <hr className="rule" style={{ margin: "20px 0" }} />
      <h3 style={{ fontSize: 22, marginBottom: 14 }}>Riwayat</h3>
      <ol className="timeline">
        {[...order.history].reverse().map((h) => (
          <li key={h.id}>
            <div className="t">{STATUS_LABELS[h.toStatus]}</div>
            <div className="d">{formatDateTime(h.createdAt)} · {h.actor === "admin" ? "Admin" : h.actor === "customer" ? "Customer" : "Sistem"}</div>
            {h.note && <div className="n">{h.note}</div>}
          </li>
        ))}
      </ol>
    </Modal>
  );
}

function ServicesTab({ repo, services, refresh }: { repo: Repo; services: Service[]; refresh: () => Promise<void> }) {
  const [edit, setEdit] = useState<Service | null>(null);
  const [del, setDel] = useState<Service | null>(null);
  const [error, setError] = useState("");
  async function save() {
    if (!edit) return;
    try { await repo.adminSaveService(edit); setEdit(null); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan."); }
  }
  return (
    <>
      <div className="admin-head">
        <h2 style={{ fontSize: 36 }}>Layanan</h2>
        <button className="btn btn-sm" onClick={() => setEdit({ id: `new-${uuid()}`, name: "", description: "", priceFrom: null, active: true, sortOrder: services.length + 1 })}>
          <Plus size={15} /> Tambah layanan
        </button>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      <p style={{ color: "var(--muted)" }}>{BUSINESS.limitation}</p>
      <div className="item-list two">
        {services.map((s) => (
          <article className="item-card" key={s.id}>
            <div className="top">
              <div className="title">{s.name}</div>
              <span className={s.active ? "badge badge-active" : "badge"}>{s.active ? "Aktif" : "Nonaktif"}</span>
            </div>
            <p className="desc">{s.description}</p>
            <dl className="meta">
              <div><dt>Harga mulai</dt><dd>{s.priceFrom ? formatIDR(s.priceFrom) : "Tanya admin"}</dd></div>
            </dl>
            <div className="actions">
              <button className="btn btn-ghost" onClick={() => setEdit({ ...s })}>Ubah layanan</button>
              <button className="btn btn-danger icon-only" onClick={() => setDel(s)} aria-label={`Hapus ${s.name}`}><Trash2 size={17} /></button>
            </div>
          </article>
        ))}
      </div>
      {edit && (
        <Modal title={edit.id.startsWith("new-") ? "Tambah layanan" : "Ubah layanan"} onClose={() => setEdit(null)}>
          <div className="field"><label>Nama layanan</label>
            <input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
          <div className="field"><label>Deskripsi</label>
            <textarea className="input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
          <div className="field"><label>Harga indikatif “mulai dari” (Rp, kosongkan bila tanya admin)</label>
            <input className="input" type="number" min={0} value={edit.priceFrom ?? ""}
                   onChange={(e) => setEdit({ ...edit, priceFrom: e.target.value === "" ? null : Number(e.target.value) })} /></div>
          <label style={{ display: "flex", gap: 8, fontSize: 14.5 }}>
            <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
            Aktif (tampil di website)
          </label>
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button className="btn" onClick={save} disabled={!edit.name.trim()}>Simpan</button>
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>Batal</button>
          </div>
        </Modal>
      )}
      {del && (
        <ConfirmDialog title="Hapus layanan?" danger confirmLabel="Ya, hapus"
          message={`Layanan "${del.name}" akan dihapus dari katalog.`}
          onCancel={() => setDel(null)}
          onConfirm={async () => { await repo.adminDeleteService(del.id); setDel(null); await refresh(); }} />
      )}
    </>
  );
}

function PortfolioTab({ repo, portfolio, refresh }: { repo: Repo; portfolio: PortfolioItem[]; refresh: () => Promise<void> }) {
  const [edit, setEdit] = useState<PortfolioItem | null>(null);
  const [del, setDel] = useState<PortfolioItem | null>(null);
  async function onPhoto(file: File | undefined) {
    if (!file || !edit) return;
    const url = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    setEdit({ ...edit, imageUrl: url, isIllustration: false });
  }
  return (
    <>
      <div className="admin-head">
        <h2 style={{ fontSize: 36 }}>Portfolio</h2>
        <button className="btn btn-sm" onClick={() => setEdit({ id: `new-${uuid()}`, title: "", description: "", imageUrl: null, isIllustration: true, active: true, sortOrder: portfolio.length + 1 })}>
          <Plus size={15} /> Tambah portfolio
        </button>
      </div>
      <p style={{ color: "var(--muted)" }}>
        Item berlabel ilustrasi ditampilkan sebagai contoh, bukan hasil karya. Unggah foto asli
        hasil jahitan FAIS JAHIT untuk menggantikannya.
      </p>
      <div className="item-list two">
        {portfolio.map((p) => (
          <article className="item-card" key={p.id}>
            <div className="top">
              <div className="title">{p.title}</div>
              <span className={p.active ? "badge badge-active" : "badge"}>{p.active ? "Aktif" : "Nonaktif"}</span>
            </div>
            <p className="desc">{p.description}</p>
            <dl className="meta">
              <div><dt>Jenis</dt><dd>{p.isIllustration ? "Ilustrasi contoh" : "Foto asli"}</dd></div>
            </dl>
            <div className="actions">
              <button className="btn btn-ghost" onClick={() => setEdit({ ...p })}>Ubah portfolio</button>
              <button className="btn btn-danger icon-only" onClick={() => setDel(p)} aria-label={`Hapus ${p.title}`}><Trash2 size={17} /></button>
            </div>
          </article>
        ))}
      </div>
      {edit && (
        <Modal title="Portfolio" onClose={() => setEdit(null)}>
          <div className="field"><label>Judul</label>
            <input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
          <div className="field"><label>Deskripsi</label>
            <textarea className="input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
          <div className="field"><label>Foto hasil asli (opsional)</label>
            <input className="input" type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} />
            <p className="hint">Tanpa foto, item tampil sebagai panel ilustrasi berlabel contoh.</p></div>
          <label style={{ display: "flex", gap: 8, fontSize: 14.5 }}>
            <input type="checkbox" checked={edit.isIllustration}
                   onChange={(e) => setEdit({ ...edit, isIllustration: e.target.checked })} />
            Ini ilustrasi contoh (bukan hasil karya asli)
          </label>
          <label style={{ display: "flex", gap: 8, fontSize: 14.5, marginTop: 8 }}>
            <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
            Aktif (tampil di website)
          </label>
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button className="btn" disabled={!edit.title.trim()}
                    onClick={async () => { await repo.adminSavePortfolio(edit); setEdit(null); await refresh(); }}>Simpan</button>
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>Batal</button>
          </div>
        </Modal>
      )}
      {del && (
        <ConfirmDialog title="Hapus portfolio?" danger confirmLabel="Ya, hapus"
          message={`"${del.title}" akan dihapus.`} onCancel={() => setDel(null)}
          onConfirm={async () => { await repo.adminDeletePortfolio(del.id); setDel(null); await refresh(); }} />
      )}
    </>
  );
}

function CustomersTab({ orders }: { orders: Order[] }) {
  const customers = useMemo(() => {
    const map = new Map<string, { name: string; whatsapp: string; orders: number; last: string; spent: number }>();
    for (const o of orders) {
      const c = map.get(o.whatsapp) ?? { name: o.customerName, whatsapp: o.whatsapp, orders: 0, last: o.createdAt, spent: 0 };
      c.orders += 1;
      if (o.createdAt > c.last) { c.last = o.createdAt; c.name = o.customerName; }
      if (o.status === "COMPLETED" && o.price !== null) c.spent += o.price + (o.pickupFee ?? 0);
      map.set(o.whatsapp, c);
    }
    return [...map.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [orders]);
  return (
    <>
      <h2 className="admin-title">Customer</h2>
      <p className="admin-sub">Semua customer yang pernah order.</p>
      {customers.length === 0 ? (
        <EmptyState title="Belum ada customer" body="Customer muncul otomatis dari order yang masuk." />
      ) : (
        <div className="item-list two">
          {customers.map((c) => (
            <article className="item-card" key={c.whatsapp}>
              <div className="title">{c.name}</div>
              <div className="sub">+{c.whatsapp}</div>
              <dl className="meta">
                <div><dt>Jumlah order</dt><dd>{c.orders}</dd></div>
                <div><dt>Total selesai</dt><dd>{formatIDR(c.spent)}</dd></div>
                <div><dt>Terakhir order</dt><dd>{formatDate(c.last)}</dd></div>
              </dl>
              <div className="actions">
                <a className="btn btn-blue" target="_blank" rel="noreferrer"
                   href={waLink(c.whatsapp, `Halo ${c.name}, ini FAIS JAHIT.`)}>
                  <MessageCircle size={16} /> Chat WhatsApp
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function ReviewsTab({ repo, reviews, refresh }: { repo: Repo; reviews: Review[]; refresh: () => Promise<void> }) {
  const [edit, setEdit] = useState<Review | null>(null);
  const [del, setDel] = useState<Review | null>(null);
  return (
    <>
      <div className="admin-head">
        <h2 style={{ fontSize: 36 }}>Ulasan</h2>
        <button className="btn btn-sm" onClick={() => setEdit({ id: `new-${uuid()}`, customerName: "", rating: 5, body: "", approved: false, createdAt: new Date().toISOString() })}>
          <Plus size={15} /> Tambah ulasan asli
        </button>
      </div>
      <p style={{ color: "var(--muted)" }}>
        Hanya ulasan asli dari customer yang boleh ditampilkan. Ulasan tampil di website
        setelah kamu centang “disetujui”.
      </p>
      {reviews.length === 0 ? (
        <EmptyState title="Belum ada ulasan" body="Belum ada ulasan customer. Bagian ulasan tidak ditampilkan di website sampai ada ulasan asli yang disetujui." />
      ) : (
        <div className="item-list two">
          {reviews.map((r) => (
            <article className="item-card" key={r.id}>
              <div className="top">
                <div className="title">{r.customerName}</div>
                <span className={r.approved ? "badge badge-active" : "badge badge-pending"}>
                  {r.approved ? "Tampil" : "Belum tampil"}
                </span>
              </div>
              <div className="sub">Rating {r.rating} dari 5</div>
              <p className="desc">“{r.body}”</p>
              <div className="actions">
                <button className="btn btn-ghost" onClick={() => setEdit({ ...r })}>Ubah ulasan</button>
                <button className="btn btn-danger icon-only" onClick={() => setDel(r)} aria-label="Hapus ulasan"><Trash2 size={17} /></button>
              </div>
            </article>
          ))}
        </div>
      )}
      {edit && (
        <Modal title="Ulasan customer" onClose={() => setEdit(null)}>
          <div className="field"><label>Nama customer</label>
            <input className="input" value={edit.customerName} onChange={(e) => setEdit({ ...edit, customerName: e.target.value })} /></div>
          <div className="field"><label>Rating (1–5)</label>
            <input className="input" type="number" min={1} max={5} value={edit.rating}
                   onChange={(e) => setEdit({ ...edit, rating: Number(e.target.value) })} /></div>
          <div className="field"><label>Isi ulasan (persis kata customer)</label>
            <textarea className="input" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
          <label style={{ display: "flex", gap: 8, fontSize: 14.5 }}>
            <input type="checkbox" checked={edit.approved} onChange={(e) => setEdit({ ...edit, approved: e.target.checked })} />
            Disetujui — tampil di website
          </label>
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button className="btn" disabled={!edit.customerName.trim() || !edit.body.trim()}
                    onClick={async () => { await repo.adminSaveReview(edit); setEdit(null); await refresh(); }}>Simpan</button>
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>Batal</button>
          </div>
        </Modal>
      )}
      {del && (
        <ConfirmDialog title="Hapus ulasan?" danger confirmLabel="Ya, hapus"
          message={`Ulasan dari ${del.customerName} akan dihapus.`} onCancel={() => setDel(null)}
          onConfirm={async () => { await repo.adminDeleteReview(del.id); setDel(null); await refresh(); }} />
      )}
    </>
  );
}

function ReportsTab({ orders, payments }: { orders: Order[]; payments: Payment[] }) {
  const completed = orders.filter((o) => o.status === "COMPLETED");
  const billed = completed.reduce((a, o) => a + (o.price ?? 0) + (o.pickupFee ?? 0), 0);
  const received = payments.reduce((a, p) => a + p.amount, 0);
  const byMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) {
      const k = p.createdAt.slice(0, 7);
      map.set(k, (map.get(k) ?? 0) + p.amount);
    }
    return [...map.entries()].sort().reverse();
  }, [payments]);
  return (
    <>
      <h2 className="admin-title">Laporan</h2>
      <p className="admin-sub">Pendapatan dari pembayaran yang tercatat.</p>
      <div className="stat-grid">
        <div className="stat"><div className="v money">{formatIDR(received)}</div><div className="l">Diterima</div></div>
        <div className="stat"><div className="v money">{formatIDR(billed)}</div><div className="l">Order selesai</div></div>
        <div className="stat"><div className="v">{completed.length}</div><div className="l">Order selesai</div></div>
        <div className="stat"><div className="v">{orders.filter((o) => o.paid).length}</div><div className="l">Order lunas</div></div>
      </div>
      <h3 style={{ fontSize: 26, margin: "32px 0 14px" }}>Pendapatan per bulan</h3>
      {byMonth.length === 0 ? (
        <EmptyState title="Belum ada pembayaran" body="Catat pembayaran dari detail order untuk melihat laporan di sini." />
      ) : (
        <div className="item-list two">
          {byMonth.map(([m, v]) => (
            <article className="item-card" key={m}>
              <div className="top">
                <div className="title">{new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(m + "-01T00:00:00+07:00"))}</div>
                <div className="title" style={{ color: "var(--blue-dark)" }}>{formatIDR(v)}</div>
              </div>
            </article>
          ))}
        </div>
      )}
      <h3 style={{ fontSize: 26, margin: "32px 0 14px" }}>Riwayat pembayaran</h3>
      {payments.length === 0 ? (
        <EmptyState title="Belum ada pembayaran tercatat" body="Pembayaran yang dicatat admin akan muncul di sini." />
      ) : (
        <div className="item-list two">
          {payments.map((p) => (
            <article className="item-card" key={p.id}>
              <div className="top">
                <div>
                  <div className="title">{p.orderNumber}</div>
                  <div className="sub">{formatDateTime(p.createdAt)}</div>
                </div>
                <div className="title" style={{ color: "var(--blue-dark)" }}>{formatIDR(p.amount)}</div>
              </div>
              <dl className="meta">
                <div><dt>Metode</dt><dd>{p.method}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function SettingsTab({ repo, settings, refresh }: { repo: Repo; settings: BusinessSettings; refresh: () => Promise<void> }) {
  const [form, setForm] = useState(settings);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof BusinessSettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <h2 className="admin-title">Pengaturan</h2>
      <p className="admin-sub">Info bisnis yang tampil di website.</p>
      {saved && <div className="alert alert-ok">Pengaturan tersimpan.</div>}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="form-card" style={{ maxWidth: 640 }}>
        <div className="field"><label>Nama bisnis</label>
          <input className="input" value={form.businessName} onChange={set("businessName")} /></div>
        <div className="field"><label>Tagline</label>
          <input className="input" value={form.tagline} onChange={set("tagline")} /></div>
        <div className="field"><label>WhatsApp bisnis (format 62…)</label>
          <input className="input" value={form.whatsapp} onChange={set("whatsapp")} /></div>
        <div className="field"><label>Alamat</label>
          <textarea className="input" value={form.address} onChange={set("address")} /></div>
        <div className="field"><label>Jam buka</label>
          <input className="input" value={form.openingHours} onChange={set("openingHours")} /></div>
        <div className="field"><label>Pengumuman di homepage (kosongkan untuk menyembunyikan)</label>
          <input className="input" value={form.announcement} onChange={set("announcement")} /></div>
        <button className="btn" onClick={async () => {
          try { await repo.adminSaveSettings(form); setSaved(true); setError(""); await refresh(); }
          catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan."); }
        }}>Simpan pengaturan</button>
      </div>
    </>
  );
}
