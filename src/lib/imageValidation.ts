/**
 * Strict server-side request-body and binary image format validation.
 * Validates actual magic bytes and cross-checks declared MIME type.
 */

export type AllowedImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/avif";

export const ALLOWED_IMAGE_MIMES = new Set<AllowedImageMime>([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export const MAX_IMAGE_BINARY_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_BASE64_CHARS = Math.ceil((MAX_IMAGE_BINARY_BYTES * 4) / 3) + 128;
export const MAX_ORGANIZE_REQUEST_BYTES = MAX_IMAGE_BASE64_CHARS + 16 * 1024; // base64 + JSON envelope

export type BodyReadResult =
  | { ok: true; text: string }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Bounded streaming reader enforcing byte limit BEFORE full JSON parsing.
 * Does not rely solely on client-supplied Content-Length header.
 */
export async function readBoundedRequestText(
  req: Request,
  maxBytes: number
): Promise<BodyReadResult> {
  const clHeader = req.headers.get("content-length");
  if (clHeader) {
    const declared = Number(clHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: "Request body too large." };
    }
  }

  if (!req.body) {
    return { ok: false, status: 400, error: "Missing request body." };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413, error: "Request body too large." };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Failed to read request body." };
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, text: new TextDecoder("utf-8").decode(combined) };
}

/**
 * Detect actual image MIME strictly from binary magic bytes.
 * For AVIF, verifies ISO-BMFF ftyp box AND requires an AVIF/AVIS brand.
 */
export function detectImageMimeFromBytes(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF <size> WEBP
  if (
    buf.slice(0, 4).toString("ascii") === "RIFF" &&
    buf.slice(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // Strict ISO-BMFF AVIF: [boxSize:4]["ftyp":4][majorBrand:4][minorVersion:4][compatibleBrands...]
  if (buf.length >= 16 && buf.slice(4, 8).toString("ascii") === "ftyp") {
    const boxSize = buf.readUInt32BE(0);
    if (boxSize >= 16 && boxSize <= Math.min(buf.length, 256)) {
      const majorBrand = buf.slice(8, 12).toString("ascii");
      if (majorBrand === "avif" || majorBrand === "avis") {
        return "image/avif";
      }
      // Check compatible brands inside the ftyp box
      for (let i = 16; i + 4 <= boxSize; i += 4) {
        const brand = buf.slice(i, i + 4).toString("ascii");
        if (brand === "avif" || brand === "avis") {
          return "image/avif";
        }
      }
    }
  }

  return null;
}

export function validateImagePayload(
  rawBase64: string,
  declaredMime: string
):
  | { ok: true; base64: string; mimeType: AllowedImageMime }
  | { ok: false; status: 400 | 413; error: string } {
  const commaIdx = rawBase64.indexOf(",");
  const base64 = (commaIdx >= 0 ? rawBase64.slice(commaIdx + 1) : rawBase64).replace(
    /\s+/g,
    ""
  );

  if (!base64) {
    return { ok: false, status: 400, error: "Empty image data." };
  }

  if (base64.length > MAX_IMAGE_BASE64_CHARS) {
    return { ok: false, status: 413, error: "Image exceeds 5 MB limit." };
  }

  const normalizedMime = declaredMime.trim().toLowerCase() as AllowedImageMime;
  if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    return { ok: false, status: 400, error: "Unsupported image MIME type." };
  }

  // Strict base64 syntax check
  if (base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return { ok: false, status: 400, error: "Malformed base64 image data." };
  }

  const decoded = Buffer.from(base64, "base64");
  if (decoded.length === 0) {
    return { ok: false, status: 400, error: "Decoded image is empty." };
  }
  if (decoded.length > MAX_IMAGE_BINARY_BYTES) {
    return { ok: false, status: 413, error: "Image exceeds 5 MB limit." };
  }

  const detectedMime = detectImageMimeFromBytes(decoded);
  if (!detectedMime) {
    return { ok: false, status: 400, error: "Invalid or unrecognized image format." };
  }

  if (detectedMime !== normalizedMime) {
    return {
      ok: false,
      status: 400,
      error: "Image signature does not match declared MIME type.",
    };
  }

  return { ok: true, base64, mimeType: detectedMime };
}
