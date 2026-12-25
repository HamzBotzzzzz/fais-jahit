"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Camera, CheckCircle2, Home, MapPin, MessageCircle, Store, Trash2,
} from "lucide-react";
import { ALTERATION_TYPES, BUSINESS, CLOTHING_TYPES, type PickupMethod } from "@/lib/core";
import { MAX_IMAGES, isValidWhatsapp, normalizeWhatsapp, validateImageFile } from "@/lib/validate";
import { formatIDR, uuid, waLink } from "@/lib/format";
import { getRepo } from "@/lib/repo";
import { LimitationNotice } from "@/components/ui";

const STEP_LABELS = ["Data diri", "Detail pakaian", "Jemput / antar", "Periksa", "Selesai"];

interface Photo { file: File; url: string }

function OrderForm() {
  const params = useSearchParams();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [clothingType, setClothingType] = useState<string>("Celana");
  const [alterationType, setAlterationType] = useState<string>("Potong panjang/pendek");
  const [quantity, setQuantity] = useState(1);
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [pickupMethod, setPickupMethod] = useState<PickupMethod>("jemput");
  const [address, setAddress] = useState("");
  const [village, setVillage] = useState("");
  const [pickupNotes, setPickupNotes] = useState("");
  const [mapsLink, setMapsLink] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ orderNumber: string; token: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Satu idempotency key per draft: klik dobel / retry jaringan tidak membuat order ganda.
  const idempotencyKey = useMemo(() => uuid(), []);

  useEffect(() => {
    const layanan = params.get("layanan");
    if (layanan && (ALTERATION_TYPES as readonly string[]).includes(layanan)) setAlterationType(layanan);
  }, [params]);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  async function onPickFiles(list: FileList | null) {
    if (!list) return;
    const next: Photo[] = [...photos];
    const errs: string[] = [];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_IMAGES) { errs.push(`Maksimal ${MAX_IMAGES} foto per order.`); break; }
      const v = await validateImageFile(file);
      if ("error" in v) { errs.push(`"${file.name}": ${v.error}`); continue; }
      next.push({ file, url: URL.createObjectURL(file) });
    }
    setPhotos(next);
    setErrors((e) => ({ ...e, photos: errs.join(" ") }));
    if (fileRef.current) fileRef.current.value = "";
  }

  function validateStep(s: number): boolean {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (name.trim().length < 2) e.name = "Nama lengkap wajib diisi.";
      if (!isValidWhatsapp(whatsapp)) e.whatsapp = "Nomor WhatsApp tidak valid. Contoh: 0812xxxxxxx.";
    }
    if (s === 1) {
      if (quantity < 1 || quantity > 50) e.quantity = "Jumlah pakaian 1–50.";
      if (description.trim().length < 5) e.description = "Ceritakan sedikit yang perlu diperbaiki (min. 5 karakter).";
    }
    if (s === 2 && pickupMethod === "jemput") {
      if (address.trim().length < 8) e.address = "Alamat penjemputan wajib lengkap.";
      if (village.trim().length < 3) e.village = "Desa/kecamatan wajib diisi.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const repo = await getRepo();
      const res = await repo.submitOrder(
        {
          idempotencyKey, customerName: name, whatsapp,
          clothingType, alterationType, quantity, description,
          pickupMethod, pickupAddress: address, pickupVillage: village,
          pickupNotes, mapsLink,
        },
        photos.map((p) => p.file)
      );
      const token = res.token ?? sessionStorage.getItem(`fj-token-${res.order.orderNumber}`) ?? "";
      if (token) sessionStorage.setItem(`fj-token-${res.order.orderNumber}`, token);
      setResult({ orderNumber: res.order.orderNumber, token });
      setStep(4);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Gagal mengirim order. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const wa = normalizeWhatsapp(whatsapp) ?? whatsapp;

  return (
    <section className="section" style={{ paddingTop: 48 }}>
      <div className="wrap" style={{ maxWidth: 820 }}>
        <p className="eyebrow">Pesan Jasa Permak</p>
        <h1 style={{ fontSize: "clamp(34px,5vw,52px)", margin: "12px 0 10px" }}>
          {step === 4 ? "Order terkirim" : "Ceritakan pakaianmu"}
        </h1>
        <p style={{ color: "var(--ink-soft)", maxWidth: 560 }}>
          Isi form singkat ini. Admin akan memeriksa dan mengonfirmasi harga final
          sebelum pakaian dikerjakan.
        </p>
        <div style={{ margin: "22px 0" }}><LimitationNotice /></div>

        <div className="progress" aria-label={`Langkah ${step + 1} dari 5`}>
          {STEP_LABELS.map((l, i) => (
            <div key={l} className={i <= step ? "on" : ""}>
              <div className="bar" /><span>{i + 1}. {l}</span>
            </div>
          ))}
        </div>

        <div className="form-card">
          {submitError && <div className="alert" role="alert">{submitError}</div>}

          {step === 0 && (
            <>
              <h2 style={{ fontSize: 28, marginBottom: 20 }}>Data diri</h2>
              <div className="field">
                <label htmlFor="name">Nama lengkap</label>
                <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)}
                       placeholder="Nama kamu" autoComplete="name" />
                {errors.name && <p className="err">{errors.name}</p>}
              </div>
              <div className="field">
                <label htmlFor="wa">Nomor WhatsApp</label>
                <input id="wa" className="input" value={whatsapp} inputMode="tel"
                       onChange={(e) => setWhatsapp(e.target.value)}
                       placeholder="0812xxxxxxx" autoComplete="tel" />
                <p className="hint">Admin menghubungimu lewat nomor ini untuk konfirmasi harga.</p>
                {errors.whatsapp && <p className="err">{errors.whatsapp}</p>}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h2 style={{ fontSize: 28, marginBottom: 20 }}>Detail pakaian</h2>
              <div className="field">
                <label>Jenis pakaian</label>
                <div className="chip-row" role="radiogroup" aria-label="Jenis pakaian">
                  {CLOTHING_TYPES.map((t) => (
                    <button key={t} type="button" className="chip" role="radio"
                            aria-checked={clothingType === t} onClick={() => setClothingType(t)}>{t}</button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>Jenis perbaikan</label>
                <div className="chip-row" role="radiogroup" aria-label="Jenis perbaikan">
                  {ALTERATION_TYPES.map((t) => (
                    <button key={t} type="button" className="chip" role="radio"
                            aria-checked={alterationType === t} onClick={() => setAlterationType(t)}>{t}</button>
                  ))}
                </div>
              </div>
              <div className="field" style={{ maxWidth: 180 }}>
                <label htmlFor="qty">Jumlah pakaian</label>
                <input id="qty" type="number" min={1} max={50} className="input" value={quantity}
                       onChange={(e) => setQuantity(Number(e.target.value))} />
                {errors.quantity && <p className="err">{errors.quantity}</p>}
              </div>
              <div className="field">
                <label htmlFor="desc">Deskripsi / instruksi khusus</label>
                <textarea id="desc" className="input" value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Contoh: celana kepanjangan sekitar 5 cm, minta dipotong dan dikelim seperti aslinya." />
                {errors.description && <p className="err">{errors.description}</p>}
              </div>
              <div className="field">
                <label>Foto pakaian (maks. {MAX_IMAGES} foto, 5 MB/foto)</label>
                <button type="button" className="upload-box" onClick={() => fileRef.current?.click()}>
                  <Camera size={22} style={{ verticalAlign: -5, marginRight: 8 }} />
                  Ambil foto / pilih dari galeri
                </button>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
                       onChange={(e) => onPickFiles(e.target.files)} aria-label="Unggah foto pakaian" />
                <p className="hint">Foto membantu admin menilai kondisi dan menentukan harga. Format JPG, PNG, atau WebP.</p>
                {errors.photos && <p className="err">{errors.photos}</p>}
                {photos.length > 0 && (
                  <div className="thumbs">
                    {photos.map((p, i) => (
                      <div className="thumb" key={p.url}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={`Foto pakaian ${i + 1}`} />
                        <button type="button" aria-label={`Hapus foto ${i + 1}`}
                                onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 style={{ fontSize: 28, marginBottom: 20 }}>Jemput atau antar sendiri?</h2>
              <div className="choice-grid" role="radiogroup" aria-label="Metode penyerahan pakaian">
                <button type="button" className="choice" role="radio" aria-checked={pickupMethod === "jemput"}
                        onClick={() => setPickupMethod("jemput")}>
                  <Home size={24} color="var(--blue)" />
                  <h3>Jemput ke rumah</h3>
                  <p>Admin menjemput pakaian ke alamatmu.</p>
                  <p style={{ marginTop: 10, fontWeight: 700 }}>Ongkos jemput Rp1.000–Rp3.000</p>
                  <p>Nominal pastinya ditentukan admin sesuai jarak dan dikonfirmasi sebelum pengerjaan.</p>
                </button>
                <button type="button" className="choice" role="radio" aria-checked={pickupMethod === "antar"}
                        onClick={() => setPickupMethod("antar")}>
                  <Store size={24} color="var(--blue)" />
                  <h3>Antar sendiri</h3>
                  <p>Kamu antar pakaian ke workshop FAIS JAHIT.</p>
                  <p style={{ marginTop: 10, fontWeight: 700 }}>Gratis — Rp0</p>
                  <p>{BUSINESS.address}</p>
                </button>
              </div>

              {pickupMethod === "jemput" ? (
                <div style={{ marginTop: 24 }}>
                  <div className="field">
                    <label htmlFor="addr">Alamat penjemputan lengkap</label>
                    <textarea id="addr" className="input" value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              placeholder="Jalan, RT/RW, nomor rumah, patokan" />
                    {errors.address && <p className="err">{errors.address}</p>}
                  </div>
                  <div className="field">
                    <label htmlFor="village">Desa / kecamatan</label>
                    <input id="village" className="input" value={village}
                           onChange={(e) => setVillage(e.target.value)} placeholder="Contoh: Weru Lor, Weru" />
                    {errors.village && <p className="err">{errors.village}</p>}
                  </div>
                  <div className="field">
                    <label htmlFor="pnotes">Petunjuk lokasi tambahan (opsional)</label>
                    <input id="pnotes" className="input" value={pickupNotes}
                           onChange={(e) => setPickupNotes(e.target.value)}
                           placeholder="Contoh: rumah cat hijau di samping musholla" />
                  </div>
                  <div className="field">
                    <label htmlFor="maps">Link Google Maps lokasi kamu (opsional)</label>
                    <input id="maps" className="input" value={mapsLink} inputMode="url"
                           onChange={(e) => setMapsLink(e.target.value)}
                           placeholder="https://maps.app.goo.gl/..." />
                  </div>
                </div>
              ) : (
                <div className="notice" style={{ marginTop: 24 }}>
                  <MapPin size={19} />
                  <span>
                    Antar ke <strong>{BUSINESS.address}</strong> setelah admin menerima ordermu.{" "}
                    <a href={BUSINESS.mapsUrl} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>
                      Buka di Google Maps
                    </a>
                  </span>
                </div>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <h2 style={{ fontSize: 28, marginBottom: 20 }}>Periksa kembali</h2>
              <dl className="kv">
                <dt>Nama</dt><dd>{name}</dd>
                <dt>WhatsApp</dt><dd>+{wa}</dd>
                <dt>Pakaian</dt><dd>{clothingType} × {quantity}</dd>
                <dt>Perbaikan</dt><dd>{alterationType}</dd>
                <dt>Deskripsi</dt><dd>{description}</dd>
                <dt>Foto</dt><dd>{photos.length} foto terlampir</dd>
                <dt>Penyerahan</dt>
                <dd>{pickupMethod === "jemput" ? "Dijemput ke rumah" : "Antar sendiri ke workshop"}</dd>
                {pickupMethod === "jemput" && (
                  <>
                    <dt>Alamat jemput</dt><dd>{address}, {village}</dd>
                    {pickupNotes && (<><dt>Petunjuk</dt><dd>{pickupNotes}</dd></>)}
                    <dt>Estimasi ongkos jemput</dt>
                    <dd>Rp1.000–Rp3.000 — <em>belum ditentukan admin</em></dd>
                  </>
                )}
                {pickupMethod === "antar" && (
                  <><dt>Ongkos jemput</dt><dd>{formatIDR(0)} (gratis)</dd></>
                )}
                <dt>Harga perbaikan</dt><dd>Belum ditentukan admin — dikonfirmasi sebelum pengerjaan</dd>
              </dl>
              {photos.length > 0 && (
                <div className="thumbs">
                  {photos.map((p, i) => (
                    <div className="thumb" key={p.url}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt={`Foto pakaian ${i + 1}`} />
                    </div>
                  ))}
                </div>
              )}
              <label style={{ display: "flex", gap: 10, marginTop: 26, fontSize: 14.5, cursor: "pointer" }}>
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)}
                       style={{ marginTop: 4, width: 18, height: 18 }} />
                <span>
                  Saya memahami {BUSINESS.limitation} Harga final akan dikonfirmasi admin
                  dan saya setujui sebelum pengerjaan dimulai.
                </span>
              </label>
            </>
          )}

          {step === 4 && result && (
            <div style={{ textAlign: "center", padding: "12px 0" }}>
              <CheckCircle2 size={44} color="var(--ok)" />
              <p className="eyebrow" style={{ marginTop: 16 }}>Nomor order kamu</p>
              <p className="big-order-no">{result.orderNumber}</p>
              <p style={{ color: "var(--ink-soft)", maxWidth: 480, margin: "16px auto" }}>
                Simpan nomor order dan link pelacakan di bawah ini. Admin akan memeriksa
                ordermu dan mengonfirmasi harga final lewat WhatsApp / halaman pelacakan.
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <Link className="btn" href={`/lacak/?no=${result.orderNumber}&token=${result.token}`}>
                  Lacak order saya
                </Link>
                <a className="btn btn-blue" target="_blank" rel="noreferrer"
                   href={waLink(BUSINESS.whatsapp, `Halo FAIS JAHIT, saya baru saja order permak dengan nomor ${result.orderNumber}. Mohon konfirmasinya ya.`)}>
                  <MessageCircle size={17} /> Konfirmasi via WhatsApp
                </a>
              </div>
              <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 20 }}>
                Link pelacakan bersifat rahasia — jangan bagikan ke orang lain.
              </p>
            </div>
          )}

          {step < 4 && (
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 32, flexWrap: "wrap" }}>
              {step > 0 ? (
                <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>
                  <ArrowLeft size={17} /> Kembali
                </button>
              ) : <span />}
              {step < 3 ? (
                <button className="btn" onClick={() => { if (validateStep(step)) setStep(step + 1); }}>
                  Lanjut <ArrowRight size={17} />
                </button>
              ) : (
                <button className="btn" disabled={!confirmed || submitting} onClick={submit}>
                  {submitting ? <><span className="spinner" /> Mengirim…</> : "Kirim Order"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function PesanPage() {
  return (
    <Suspense fallback={<section className="section"><div className="wrap" style={{maxWidth:820}}><p className="eyebrow">Pesan Jasa Permak</p><h1 style={{fontSize:"clamp(34px,5vw,52px)",margin:"12px 0"}}>Ceritakan pakaianmu</h1><p>Memuat form order…</p></div></section>}>
      <OrderForm />
    </Suspense>
  );
}
