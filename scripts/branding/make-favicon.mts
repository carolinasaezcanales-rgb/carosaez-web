/**
 * Genera src/app/favicon.ico (ICO con PNG incrustados de 16, 32 y 48 px) desde el monograma de marca.
 * Requiere el servidor dev (los PNG salen de app/icon.tsx):
 *   node --experimental-strip-types scripts/branding/make-favicon.mts [http://localhost:3000]
 * El archivo se versiona; solo hay que regenerarlo si cambia el monograma.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:3000";
const out = resolve(import.meta.dirname, "../../src/app/favicon.ico");

async function png(size: 32 | 48) {
  const res = await fetch(`${base}/icon/${size}`);
  if (!res.ok) throw new Error(`/icon/${size} -> ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const p48 = await png(48);
const p32 = await png(32);
// 16 px: reducción desde el de 48 px con Lanczos y un toque de nitidez para que las letras se lean.
const p16 = await sharp(p48).resize(16, 16, { kernel: "lanczos3" }).sharpen().png({ compressionLevel: 9 }).toBuffer();

const images = [
  { size: 16, data: p16 },
  { size: 32, data: p32 },
  { size: 48, data: p48 },
];

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reservado
header.writeUInt16LE(1, 2); // tipo: ícono
header.writeUInt16LE(images.length, 4);

let offset = 6 + 16 * images.length;
const entries = images.map(({ size, data }) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size, 0); // ancho
  entry.writeUInt8(size, 1); // alto
  entry.writeUInt8(0, 2); // paleta
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4); // planos
  entry.writeUInt16LE(32, 6); // bits por píxel
  entry.writeUInt32LE(data.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += data.length;
  return entry;
});

writeFileSync(out, Buffer.concat([header, ...entries, ...images.map((image) => image.data)]));
console.log(`favicon.ico escrito (${offset} bytes): 16, 32 y 48 px`);
