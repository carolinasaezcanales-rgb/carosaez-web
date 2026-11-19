/** Validación de la foto: tipo real (firma del archivo), peso y dimensiones. No decodifica ni guarda nada. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_SIDE = 1280;

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

function sniff(buf: Buffer): ImageMime | null {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 24 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (buf.length > 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  return null;
}

function jpegSize(buf: Buffer): { w: number; h: number } | null {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

function webpSize(buf: Buffer): { w: number; h: number } | null {
  const kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  if (kind === "VP8L") {
    const b = buf.readUInt32LE(21);
    return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) };
  }
  if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  return null;
}

export type ImageCheck =
  | { ok: true; mimeType: ImageMime; data: Buffer }
  | { ok: false; reason: "peso" | "tipo" | "dimensiones" };

export function checkImage(data: Buffer): ImageCheck {
  if (data.length === 0 || data.length > MAX_IMAGE_BYTES) return { ok: false, reason: "peso" };
  const mimeType = sniff(data);
  if (!mimeType) return { ok: false, reason: "tipo" };
  const size =
    mimeType === "image/jpeg"
      ? jpegSize(data)
      : mimeType === "image/png"
        ? { w: data.readUInt32BE(16), h: data.readUInt32BE(20) }
        : webpSize(data);
  if (!size || size.w < 1 || size.h < 1 || Math.max(size.w, size.h) > MAX_IMAGE_SIDE) {
    return { ok: false, reason: "dimensiones" };
  }
  return { ok: true, mimeType, data };
}
