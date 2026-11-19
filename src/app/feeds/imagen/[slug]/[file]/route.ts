import sharp from "sharp";
import { connection } from "next/server";
import { getProduct } from "@/lib/data";
import { serverEnv } from "@/server/env";

/**
 * Imagen de producto para el feed de Google Merchant Center: `/feeds/imagen/<slug>/<n>.jpg` (n = 1, 2…).
 *
 * Por qué existe: la galería se guarda en AVIF y Merchant Center solo acepta JPEG, PNG, WebP, GIF, BMP y TIFF.
 * Aquí se convierte a JPEG (≤ 1600 px) y, como las fotos de producto se generan con IA (Gemini), se incrusta en
 * el XMP la etiqueta IPTC `DigitalSourceType = trainedAlgorithmicMedia` que exige la política de imágenes de
 * Google Merchant Center. Si algún día se suben fotografías reales, deben quedar fuera de AI_LABELLED_HOSTS.
 */

const XMP_AI = `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType></rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;

function allowedHosts(requestUrl: string) {
  const hosts = new Set([new URL(requestUrl).host]);
  try {
    hosts.add(new URL(serverEnv.media.baseUrl).host);
  } catch {
    /* sin MEDIA_BASE_URL: solo el propio origen */
  }
  return hosts;
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
  await connection();
  const { slug, file } = await params;
  const match = /^(\d{1,2})\.jpe?g$/i.exec(file);
  if (!match) return new Response("Not found", { status: 404 });

  const product = await getProduct(slug);
  const src = product?.images[Number(match[1]) - 1]?.src;
  if (!product || !src) return new Response("Not found", { status: 404 });

  const source = new URL(src, request.url);
  if (!allowedHosts(request.url).has(source.host)) return new Response("Not found", { status: 404 });

  const upstream = await fetch(source, { cache: "force-cache" });
  if (!upstream.ok) return new Response("Bad gateway", { status: 502 });

  // Fotos subidas al bucket de medios = generadas con IA (ver comentario superior). Las del repo no se etiquetan.
  const isMedia = src.startsWith("/media/") || source.pathname.includes("/media/");
  let pipeline = sharp(Buffer.from(await upstream.arrayBuffer()))
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 86, mozjpeg: true });
  if (isMedia) pipeline = pipeline.withXmp(XMP_AI);

  const body = await pipeline.toBuffer();
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
    },
  });
}
