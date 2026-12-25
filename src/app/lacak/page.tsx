"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MessageCircle, Search } from "lucide-react";
import { BUSINESS, customerCancelMode, customerCanRespondPrice, type Order } from "@/lib/core";
import { formatDate, formatDateTime, formatIDR, waLink } from "@/lib/format";
import { getRepo } from "@/lib/repo";
import { ConfirmDialog, EmptyState, StatusBadge } from "@/components/ui";

function Tracking() {
  const params = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(params.get("no") ?? "");
  const [token, setToken] = useState(params.get("token") ?? "");
  const [order, setOrder] = useState<Order | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<null | "approve" | "decline" | "cancel">(null);
  const [busy, setBusy] = useState(false);

  const lookup = useCallback(async (no: string, tk: string) => {
    setLoading(true);
    setError("");
    try {
      const repo = await getRepo();
      const o = await repo.trackOrder(no, tk);
      setOrder(o);
      setSearched(true);
      if (!o) setError("Order tidak ditemukan. Periksa nomor order dan token pelacakan dari link yang kamu terima.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat order.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const no = params.get("no");
    const tk = params.get("token");
    if (no && tk) void lookup(no, tk);
  }, [params, lookup]);

  async function act(kind: "approve" | "decline" | "cancel") {
    if (!order) return;
    setBusy(true);
    setError("");
    try {
      const repo = await getRepo();
      const updated =
        kind === "cancel"
          ? await repo.customerRequestCancel(order.orderNumber, token, "Diminta customer lewat halaman pelacakan.")
          : await repo.customerRespondPrice(order.orderNumber, token, kind === "approve");
      setOrder(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memproses.");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const cancelMode = order ? customerCancelMode(order.status) : "forbidden";
  // Tombol setujui/tolak harga tampil di ACCEPTED maupun WAITING_* (jalur penyelamat).
  const awaitingApproval = order ? customerCanRespondPrice(order) : false;
  const total = order && order.price !== null ? order.price + (order.pickupFee ?? 0) : null;

  return (
    <section className="section" style={{ paddingTop: 48 }}>
      <div className="wrap" style={{ maxWidth: 820 }}>
        <p className="eyebrow">Lacak Order</p>
        <h1 style={{ fontSize: "clamp(34px,5vw,52px)", margin: "12px 0 10px" }}>Sampai mana pakaianmu?</h1>
        <p style={{ color: "var(--ink-soft)", maxWidth: 560 }}>
          Masukkan nomor order dan token pelacakan dari link yang kamu terima setelah order.
          Tanpa perlu membuat akun.
        </p>

        <form
          className="form-card"
          style={{ marginTop: 26 }}
          onSubmit={(e) => { e.preventDefault(); void lookup(orderNumber, token); }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr auto", gap: 12 }} className="track-form">
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="no">Nomor order</label>
              <input id="no" className="input" value={orderNumber} placeholder="FJ-00001"
                     onChange={(e) => setOrderNumber(e.target.value)} required />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="tk">Token pelacakan</label>
              <input id="tk" className="input" value={token} placeholder="Token dari link pelacakan"
                     onChange={(e) => setToken(e.target.value)} required />
            </div>
            <div style={{ alignSelf: "end" }}>
              <button className="btn" type="submit" disabled={loading}>
                {loading ? <span className="spinner" /> : <Search size={17} />} Lacak
              </button>
            </div>
          </div>
          <style>{`@media(max-width:640px){.track-form{grid-template-columns:1fr!important}}`}</style>
        </form>

        {error && <div className="alert" role="alert" style={{ marginTop: 20 }}>{error}</div>}
        {searched && !order && !error && (
          <div style={{ marginTop: 20 }}>
            <EmptyState title="Order tidak ditemukan" body="Periksa kembali nomor order dan token pelacakanmu." />
          </div>
        )}

        {order && (
          <div className="form-card" style={{ marginTop: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div>
                <p className="eyebrow">Nomor order</p>
                <p className="big-order-no" style={{ fontSize: 44 }}>{order.orderNumber}</p>
                <p style={{ color: "var(--muted)", fontSize: 14, margin: "6px 0 0" }}>
                  Dikirim {formatDateTime(order.createdAt)}
                </p>
              </div>
              <StatusBadge status={order.status} />
            </div>

            <hr className="rule" style={{ margin: "24px 0" }} />
            <dl className="kv">
              <dt>Nama</dt><dd>{order.customerName}</dd>
              <dt>Pakaian</dt><dd>{order.clothingType} × {order.quantity} — {order.alterationType}</dd>
              <dt>Deskripsi</dt><dd>{order.description || "-"}</dd>
              <dt>Penyerahan</dt>
              <dd>
                {order.pickupMethod === "jemput"
                  ? `Dijemput ke rumah: ${order.pickupAddress}, ${order.pickupVillage}`
                  : `Antar sendiri ke workshop (${BUSINESS.address})`}
              </dd>
              <dt>Harga perbaikan</dt><dd>{formatIDR(order.price)}</dd>
              <dt>Ongkos jemput</dt><dd>{formatIDR(order.pickupFee)}</dd>
              {total !== null && (<><dt><strong>Total</strong></dt><dd><strong>{formatIDR(total)}</strong></dd></>)}
              <dt>Estimasi selesai</dt><dd>{formatDate(order.estimatedCompletion)}</dd>
              {order.adminNoteVisible && (<><dt>Catatan admin</dt><dd>{order.adminNoteVisible}</dd></>)}
              {order.status === "REJECTED" && order.rejectionReason && (
                <><dt>Alasan penolakan</dt><dd>{order.rejectionReason}</dd></>
              )}
              {order.status === "CANCELLED" && order.cancelReason && (
                <><dt>Alasan pembatalan</dt><dd>{order.cancelReason}</dd></>
              )}
              {order.cancellationRequested && order.status !== "CANCELLED" && (
                <><dt>Pembatalan</dt><dd>Permintaan pembatalanmu sedang menunggu persetujuan admin.</dd></>
              )}
            </dl>

            {order.images.length > 0 && (
              <div className="thumbs" style={{ marginTop: 20 }}>
                {order.images.map((img, i) => {
                  const src = img.dataUrl ?? img.signedUrl;
                  return src ? (
                    <div className="thumb" key={img.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Foto pakaian ${i + 1}`} />
                    </div>
                  ) : null;
                })}
              </div>
            )}

            {awaitingApproval && (
              <div className="notice" style={{ marginTop: 26, display: "block" }}>
                <strong>Admin sudah menetapkan harga {formatIDR(total)} (termasuk ongkos jemput).</strong>
                <p style={{ margin: "6px 0 14px" }}>
                  Pengerjaan dimulai setelah kamu menyetujui harga ini. Estimasi selesai: {formatDate(order.estimatedCompletion)}.
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="btn" disabled={busy} onClick={() => setConfirm("approve")}>Setuju, kerjakan</button>
                  <button className="btn btn-danger" disabled={busy} onClick={() => setConfirm("decline")}>Tidak setuju — minta batal</button>
                </div>
              </div>
            )}
            {order.priceApproved === true && !["COMPLETED", "CANCELLED", "REJECTED"].includes(order.status) && (
              <p style={{ marginTop: 20, color: "var(--ok)", fontWeight: 600 }}>
                Harga sudah kamu setujui. Terima kasih!
              </p>
            )}

            <hr className="rule" style={{ margin: "28px 0" }} />
            <h2 style={{ fontSize: 26, marginBottom: 20 }}>Riwayat status</h2>
            <ol className="timeline">
              {[...order.history].reverse().map((h) => (
                <li key={h.id}>
                  <div className="t"><StatusBadge status={h.toStatus} /></div>
                  <div className="d">{formatDateTime(h.createdAt)}</div>
                  {h.note && <div className="n">{h.note}</div>}
                </li>
              ))}
            </ol>

            <div style={{ display: "flex", gap: 10, marginTop: 28, flexWrap: "wrap" }}>
              <a className="btn btn-blue" target="_blank" rel="noreferrer"
                 href={waLink(BUSINESS.whatsapp, `Halo FAIS JAHIT, saya mau tanya order ${order.orderNumber}.`)}>
                <MessageCircle size={17} /> Tanya order ini via WhatsApp
              </a>
              {cancelMode !== "forbidden" && !order.cancellationRequested && (
                <button className="btn btn-danger" disabled={busy} onClick={() => setConfirm("cancel")}>
                  {cancelMode === "direct" ? "Batalkan order" : "Minta pembatalan"}
                </button>
              )}
            </div>
          </div>
        )}

        {confirm === "approve" && (
          <ConfirmDialog title="Setujui harga?"
            message={`Total ${formatIDR(total)} termasuk ongkos jemput. Setelah disetujui, admin mulai mengerjakan pakaianmu.`}
            confirmLabel="Ya, setuju" onConfirm={() => act("approve")} onCancel={() => setConfirm(null)} />
        )}
        {confirm === "decline" && (
          <ConfirmDialog title="Tidak menyetujui harga?" danger
            message="Order akan diajukan untuk dibatalkan dan menunggu persetujuan admin."
            confirmLabel="Ya, minta batal" onConfirm={() => act("decline")} onCancel={() => setConfirm(null)} />
        )}
        {confirm === "cancel" && (
          <ConfirmDialog title="Batalkan order?" danger
            message={cancelMode === "direct"
              ? "Order yang belum diterima admin akan langsung dibatalkan."
              : "Permintaan pembatalan dikirim ke admin untuk disetujui."}
            confirmLabel="Ya, batalkan" onConfirm={() => act("cancel")} onCancel={() => setConfirm(null)} />
        )}
      </div>
    </section>
  );
}

export default function LacakPage() {
  return (
    <Suspense fallback={<section className="section"><div className="wrap" style={{maxWidth:820}}><p className="eyebrow">Lacak Order</p><h1 style={{fontSize:"clamp(34px,5vw,52px)",margin:"12px 0"}}>Sampai mana pakaianmu?</h1><p>Memuat pelacakan…</p></div></section>}>
      <Tracking />
    </Suspense>
  );
}
