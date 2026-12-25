"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Info, X } from "lucide-react";
import { BUSINESS, STATUS_SHORT_LABELS, type OrderStatus } from "@/lib/core";
import { isSupabaseMode } from "@/lib/repo";
import { waLink } from "@/lib/format";

export function DemoBanner() {
  if (isSupabaseMode()) return null;
  return (
    <div className="demo-banner" role="note">
      <strong>Mode demo lokal</strong> — belum terhubung ke Supabase, data hanya tersimpan di perangkat ini.
    </div>
  );
}

export function Splash() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGone(true), 1250);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={`splash${gone ? " gone" : ""}`} aria-hidden={gone}>
      <div className="brand">FAIS JAHIT</div>
      <div className="thread" />
      <div className="sub">Alteration &amp; Repair Studio</div>
    </div>
  );
}

export function Header() {
  return (
    <header className="header">
      <div className="wrap header-in">
        <Link href="/" className="logo">
          FAIS JAHIT<small>ALTERATION &amp; REPAIR</small>
        </Link>
        <nav className="nav" aria-label="Navigasi utama">
          <Link href="/#layanan">Layanan</Link>
          <Link href="/#hasil">Hasil Jahitan</Link>
          <Link href="/#lokasi">Lokasi</Link>
          <Link href="/lacak/">Lacak Order</Link>
          <a href={waLink(BUSINESS.whatsapp, "Halo FAIS JAHIT, saya mau tanya soal permak pakaian.")} target="_blank" rel="noreferrer">
            Contact
          </a>
          <Link href="/pesan/" className="btn btn-sm nav-cta">Pesan Sekarang</Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
          <div className="logo">FAIS JAHIT<small>ALTERATION &amp; REPAIR</small></div>
          <p style={{ color: "#A3A3A3", maxWidth: 340, fontSize: 14.5 }}>
            {BUSINESS.tagline} Studio permak dan perbaikan pakaian di Weru Lor, Cirebon.
          </p>
          <p style={{ color: "#A3A3A3", fontSize: 13.5 }}>{BUSINESS.limitation}</p>
        </div>
        <div>
          <h4>Navigasi</h4>
          <ul>
            <li><Link href="/#layanan">Layanan</Link></li>
            <li><Link href="/#hasil">Hasil Jahitan</Link></li>
            <li><Link href="/pesan/">Pesan Jasa Permak</Link></li>
            <li><Link href="/lacak/">Lacak Order</Link></li>
            <li><Link href="/admin/">Admin</Link></li>
          </ul>
        </div>
        <div>
          <h4>Kontak &amp; Lokasi</h4>
          <ul>
            <li>{BUSINESS.address}</li>
            <li>
              <a href={waLink(BUSINESS.whatsapp, "Halo FAIS JAHIT, saya mau tanya soal permak pakaian.")} target="_blank" rel="noreferrer">
                WhatsApp +{BUSINESS.whatsapp}
              </a>
            </li>
            <li><a href={BUSINESS.mapsUrl} target="_blank" rel="noreferrer">Buka di Google Maps</a></li>
          </ul>
        </div>
      </div>
      <div className="wrap" style={{ marginTop: 40, paddingTop: 20, borderTop: "1px solid #333333", fontSize: 13, color: "#A3A3A3" }}>
        © {new Date().getFullYear()} FAIS JAHIT — Weru Lor, Kabupaten Cirebon.
      </div>
    </footer>
  );
}

export function LimitationNotice() {
  return (
    <div className="notice" role="note">
      <Info size={19} aria-hidden />
      <span><strong>Perlu diketahui:</strong> {BUSINESS.limitation}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const cls =
    status === "PENDING" ? "badge-pending"
    : ["REJECTED", "CANCELLED"].includes(status) ? "badge-bad"
    : status === "COMPLETED" ? "badge-done"
    : "badge-active";
  return <span className={`badge ${cls}`}>{STATUS_SHORT_LABELS[status]}</span>;
}

export function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => { if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); } }),
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="reveal" style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

export function Modal({
  title, children, onClose,
}: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button onClick={onClose} aria-label="Tutup" className="modal-close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title, message, confirmLabel = "Ya, lanjutkan", danger = false, onConfirm, onCancel,
}: {
  title: string; message: string; confirmLabel?: string; danger?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p style={{ color: "var(--ink-soft)" }}>{message}</p>
      <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap" }}>
        <button className={`btn ${danger ? "btn-danger" : ""}`} onClick={onConfirm}>{confirmLabel}</button>
        <button className="btn btn-ghost" onClick={onCancel}>Batal</button>
      </div>
    </Modal>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p style={{ margin: 0 }}>{body}</p>
    </div>
  );
}

/** Panel ilustrasi pola jahit (SVG buatan sendiri) untuk portfolio contoh. */
export function StitchArt({ variant = 0 }: { variant?: number }) {
  const hues = ["#3867FF", "#3867FF", "#171717"];
  const c = hues[variant % hues.length];
  return (
    <svg viewBox="0 0 400 300" width="100%" height="100%" role="img" aria-label="Ilustrasi pola jahitan" preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="300" fill="#F5F5F5" />
      {Array.from({ length: 9 }).map((_, i) => (
        <line key={i} x1={0} y1={30 + i * 30} x2={400} y2={30 + i * 30} stroke="#E5E5E5" strokeWidth="1" />
      ))}
      <path d="M40 230 C 120 90, 200 260, 270 130 S 350 90, 368 70" fill="none" stroke={c} strokeWidth="2.5" strokeDasharray="9 7" />
      <g transform="translate(352 52) rotate(38)">
        <rect x="-3" y="-34" width="6" height="68" rx="3" fill="#171717" />
        <ellipse cx="0" cy="-24" rx="2.4" ry="7" fill="#F5F5F5" />
      </g>
      <circle cx="86" cy="96" r="17" fill="none" stroke={c} strokeWidth="2" />
      <circle cx="86" cy="96" r="3" fill={c} />
      <circle cx="78" cy="88" r="2" fill={c} /><circle cx="94" cy="88" r="2" fill={c} />
      <circle cx="78" cy="104" r="2" fill={c} /><circle cx="94" cy="104" r="2" fill={c} />
      <text x="40" y="272" fontFamily="Georgia,serif" fontStyle="italic" fontSize="19" fill="#737373">
        pola · ukuran · jahitan
      </text>
    </svg>
  );
}
