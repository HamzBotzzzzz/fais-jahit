"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, CheckCircle2, MapPin, MessageCircle, PackageCheck, Ruler,
  Scissors, Shirt, Sparkles, Truck, CircleDot, Wrench, Layers,
} from "lucide-react";
import { BUSINESS, type PortfolioItem, type Review, type Service } from "@/lib/core";
import { SEED_PORTFOLIO, SEED_SERVICES } from "@/lib/seed";
import { getRepo } from "@/lib/repo";
import { formatIDR, waLink } from "@/lib/format";
import { LimitationNotice, Reveal, StitchArt } from "@/components/ui";

const SERVICE_ICONS = [Scissors, Ruler, CircleDot, Layers, Wrench, Sparkles];

export default function HomePage() {
  const [services, setServices] = useState<Service[]>(SEED_SERVICES);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>(SEED_PORTFOLIO);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const repo = await getRepo();
        const [svc, pf, rv, st] = await Promise.all([
          repo.listServices(), repo.listPortfolio(), repo.listApprovedReviews(), repo.getSettings(),
        ]);
        if (svc.length) setServices(svc.filter((x) => x.active));
        if (pf.length) setPortfolio(pf.filter((x) => x.active));
        setReviews(rv);
        setAnnouncement(st.announcement);
      } catch {
        /* tampilkan data awal */
      }
    })();
  }, []);

  return (
    <>
      {announcement && (
        <div style={{ background: "var(--blue)", color: "#fff", textAlign: "center", padding: "10px 16px", fontSize: 14 }}>
          {announcement}
        </div>
      )}

      {/* HERO */}
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">Studio Permak · Weru Lor, Cirebon</p>
            <h1>Pakaian lama, <em>kembali nyaman.</em></h1>
            <p className="lead">
              Layanan permak dan perbaikan pakaian dengan perhatian pada setiap detail.
              Celana kepanjangan, pinggang longgar, resleting macet — bawa ke sini,
              pulang dengan jahitan yang lebih pas.
            </p>
            <div className="hero-ctas">
              <Link href="/pesan/" className="btn">Pesan Jasa Permak <ArrowRight size={17} /></Link>
              <a className="btn btn-ghost" target="_blank" rel="noreferrer"
                 href={waLink(BUSINESS.whatsapp, "Halo FAIS JAHIT, saya mau tanya soal permak pakaian.")}>
                <MessageCircle size={17} /> Tanya via WhatsApp
              </a>
            </div>
          </div>
          <Reveal>
            <div className="hero-panel">
              <p className="eyebrow">Cara pesan</p>
              <div style={{ display: "grid", gap: 14, marginTop: 16, fontSize: 15 }}>
                <span><strong>1.</strong> Isi form order + foto pakaian</span>
                <span><strong>2.</strong> Admin konfirmasi harga &amp; estimasi</span>
                <span><strong>3.</strong> Pakaian dijemput atau kamu antar sendiri</span>
                <span><strong>4.</strong> Selesai, siap dipakai lagi</span>
              </div>
              <div className="stitch" />
              <p style={{ margin: 0, fontSize: 14, color: "var(--ink-soft)" }}>
                Ongkos jemput ke rumah <strong>Rp1.000–Rp3.000</strong> (ditentukan admin sesuai jarak).
                Antar sendiri ke workshop <strong>gratis</strong>.
              </p>
            </div>
          </Reveal>
        </div>
        <div className="wrap" style={{ marginTop: 44 }}>
          <LimitationNotice />
        </div>
      </section>

      {/* LAYANAN */}
      <section className="section" id="layanan">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">Layanan</p>
              <h2>Yang bisa kami perbaiki</h2>
            </div>
            <p>Harga final selalu dikonfirmasi admin sebelum pengerjaan dimulai — tidak ada biaya kejutan.</p>
          </div>
          <div className="svc-grid">
            {services.map((svc, i) => {
              const Icon = SERVICE_ICONS[i % SERVICE_ICONS.length];
              return (
                <article className="svc" key={svc.id}>
                  <div className="ic"><Icon size={26} strokeWidth={1.6} /></div>
                  <h3>{svc.name}</h3>
                  <p>{svc.description}</p>
                  <p className="price">
                    {svc.priceFrom ? `Mulai ${formatIDR(svc.priceFrom)}` : "Harga dikonfirmasi admin"}
                  </p>
                  <p className="avail"><CheckCircle2 size={14} style={{ verticalAlign: -2 }} /> Tersedia</p>
                  <Link href={`/pesan/?layanan=${encodeURIComponent(svc.name)}`}
                        style={{ fontWeight: 600, color: "var(--blue)", fontSize: 14.5 }}>
                    Pesan layanan ini →
                  </Link>
                </article>
              );
            })}
          </div>
          <div style={{ marginTop: 24 }}><LimitationNotice /></div>
        </div>
      </section>

      {/* PORTFOLIO */}
      <section className="section" id="hasil" style={{ background: "var(--surface-2)", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">Hasil Jahitan</p>
              <h2>Contoh jenis pekerjaan</h2>
            </div>
            <p>Panel di bawah adalah ilustrasi jenis pekerjaan. Foto hasil karya asli FAIS JAHIT akan ditampilkan di sini setelah diunggah admin.</p>
          </div>
          <div className="pf-grid">
            {portfolio.map((p, i) => (
              <Reveal key={p.id} delay={i * 80}>
                <article className="pf">
                  <div className="art">
                    {p.imageUrl && !p.isIllustration
                      ? // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt={p.title} />
                      : <StitchArt variant={i} />}
                  </div>
                  <div className="body">
                    {p.isIllustration && <span className="tag">Contoh ilustrasi — bukan hasil karya FAIS JAHIT</span>}
                    <h3>{p.title}</h3>
                    <p>{p.description}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CARA KERJA */}
      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">Cara Kerja</p>
              <h2>Dari order sampai kembali pas</h2>
            </div>
          </div>
          <div className="steps">
            {[
              { icon: Shirt, t: "Pesan & kirim foto", d: "Isi form order, unggah foto pakaian, dan ceritakan yang perlu diperbaiki." },
              { icon: MessageCircle, t: "Konfirmasi harga", d: "Admin memeriksa order lalu menetapkan harga final, ongkos jemput, dan estimasi selesai. Kamu setujui dulu sebelum dikerjakan." },
              { icon: Truck, t: "Jemput atau antar", d: "Pakaian dijemput ke rumah (Rp1.000–Rp3.000) atau kamu antar sendiri ke workshop secara gratis." },
              { icon: PackageCheck, t: "Selesai & kembali", d: "Pantau status order kapan saja. Setelah selesai, pakaian siap diambil atau dikirim kembali." },
            ].map((st, i) => (
              <div className="step" key={st.t}>
                <div className="no">{String(i + 1).padStart(2, "0")}</div>
                <h3>{st.t}</h3>
                <p>{st.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* REVIEW (hanya yang asli & disetujui admin) */}
      {reviews.length > 0 && (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head">
              <div>
                <p className="eyebrow">Kata Customer</p>
                <h2>Ulasan pelanggan</h2>
              </div>
            </div>
            <div className="pf-grid">
              {reviews.map((r) => (
                <article className="pf" key={r.id}>
                  <div className="body">
                    <p style={{ fontFamily: "var(--serif)", fontSize: 21, fontStyle: "italic" }}>“{r.body}”</p>
                    <p style={{ marginTop: 12, fontWeight: 700, fontSize: 14 }}>{r.customerName}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* LOKASI + KONTAK */}
      <section className="section" id="lokasi" style={{ borderTop: "1px solid var(--line)" }}>
        <div className="wrap loc-grid">
          <div>
            <p className="eyebrow">Lokasi Workshop</p>
            <p className="addr">{BUSINESS.address}</p>
            <p style={{ color: "var(--ink-soft)", maxWidth: 440 }}>
              Antar pakaianmu langsung ke workshop, atau minta dijemput ke rumah
              dengan ongkos Rp1.000–Rp3.000 tergantung jarak.
            </p>
            <a className="btn btn-ghost" href={BUSINESS.mapsUrl} target="_blank" rel="noreferrer">
              <MapPin size={17} /> Buka di Google Maps
            </a>
          </div>
          <div>
            <p className="eyebrow">Kontak</p>
            <p className="addr">Tanya dulu, boleh banget.</p>
            <p style={{ color: "var(--ink-soft)", maxWidth: 440 }}>
              Belum yakin pakaianmu bisa diperbaiki? Kirim foto lewat WhatsApp,
              admin bantu nilai dulu sebelum kamu order.
            </p>
            <a className="btn btn-blue" target="_blank" rel="noreferrer"
               href={waLink(BUSINESS.whatsapp, "Halo FAIS JAHIT, saya mau tanya soal permak pakaian.")}>
              <MessageCircle size={17} /> Chat WhatsApp +{BUSINESS.whatsapp}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
