// Validasi input customer — dipakai form, demo store, dan dicerminkan di RPC SQL.

/** Normalisasi nomor WA Indonesia ke format 62xxxxxxxxxx. Null bila tidak valid. */
export function normalizeWhatsapp(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "").replace(/^\+/, "");
  let n = digits;
  if (n.startsWith("0")) n = "62" + n.slice(1);
  else if (n.startsWith("8")) n = "62" + n;
  // Nomor seluler Indonesia: 628 + 7..12 digit.
  if (!/^628\d{7,12}$/.test(n)) return null;
  return n;
}

export function isValidWhatsapp(raw: string): boolean {
  return normalizeWhatsapp(raw) !== null;
}

export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ImageKind = "jpeg" | "png" | "webp";

/** Cek magic bytes, bukan MIME dari client. */
export function sniffImageKind(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  )
    return "png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // RIFF
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 // WEBP
  )
    return "webp";
  return null;
}

export async function validateImageFile(
  file: { size: number; arrayBuffer(): Promise<ArrayBuffer> }
): Promise<{ kind: ImageKind } | { error: string }> {
  if (file.size === 0) return { error: "File kosong." };
  if (file.size > MAX_IMAGE_BYTES)
    return { error: `Ukuran foto maksimal ${MAX_IMAGE_BYTES / 1024 / 1024} MB per foto.` };
  const head = new Uint8Array(await file.arrayBuffer()).slice(0, 16);
  const kind = sniffImageKind(head);
  if (!kind) return { error: "Format foto harus JPG, PNG, atau WebP." };
  return { kind };
}

export function extForKind(kind: ImageKind): string {
  return kind === "jpeg" ? "jpg" : kind;
}
