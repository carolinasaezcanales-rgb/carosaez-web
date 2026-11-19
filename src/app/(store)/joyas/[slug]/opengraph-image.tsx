import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { getCollection, getMaterial } from "@/lib/catalog";
import { getProduct, getProducts } from "@/lib/data";
import { formatPrice, installment } from "@/lib/format";
import { commerce, site } from "@/lib/site";

export const alt = "Joya de Caro Sáez Joyas";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Una imagen por joya, generada en el build junto a cada ficha.
export async function generateStaticParams() {
  const products = await getProducts();
  return products.map((product) => ({ slug: product.slug }));
}

const palette = {
  cream: "#faf7f2",
  sand: "#f3ebe1",
  gold: "#c9a964",
  taupe: "#7a6e60",
  bronze: "#87674a",
  ink: "#3b322a",
  line: "#e5d9cb",
};

// Juego de caracteres fijo: una sola descarga por fuente, compartida por todas las joyas.
const GLYPHS =
  "ABCDEFGHIJKLMNÑOPQRSTUVWXYZabcdefghijklmnñopqrstuvwxyzÁÉÍÓÚÜáéíóúü0123456789 .,:;·•–—-'’“”¡!¿?()&/%+×$#";

/** Descarga una fuente de Google Fonts en TTF (Satori no lee woff2). Si falla, se usa la fuente por defecto. */
async function loadGoogleFont(family: string, axes: string): Promise<ArrayBuffer | null> {
  "use cache";
  try {
    const query = `family=${family.replace(/ /g, "+")}:${axes}&text=${encodeURIComponent(GLYPHS)}`;
    const css = await fetch(`https://fonts.googleapis.com/css2?${query}`, {
      signal: AbortSignal.timeout(8000),
    }).then((response) => response.text());
    const source = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!source) throw new Error(`Sin TTF para ${family}`);
    const response = await fetch(source, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const font = await response.arrayBuffer();
    cacheLife("max");
    return font;
  } catch {
    cacheLife("hours");
    return null;
  }
}

/** Foto principal de la joya como data URI (lectura síncrona: compatible con el prerender). */
function readProductPhoto(slug: string) {
  try {
    const file = readFileSync(join(process.cwd(), "src/assets/photos", `${slug}-1.jpg`));
    return `data:image/jpeg;base64,${file.toString("base64")}`;
  } catch {
    return null;
  }
}

function SparkleMark({ size: side, color }: { size: number; color: string }) {
  return (
    <svg width={side} height={side} viewBox="0 0 24 24">
      <path
        fill={color}
        d="M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z"
      />
    </svg>
  );
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const collection = getCollection(product.collection);
  const material = getMaterial(product.material);
  const photo = readProductPhoto(product.slug);
  const domain = new URL(site.url).host.replace(/^www\./, "");

  const [playfair, playfairItalic, montserrat] = await Promise.all([
    loadGoogleFont("Playfair Display", "ital,wght@0,400"),
    loadGoogleFont("Playfair Display", "ital,wght@1,400"),
    loadGoogleFont("Montserrat", "wght@500"),
  ]);

  const fonts = [
    playfair && { name: "Playfair Display", data: playfair, weight: 400 as const, style: "normal" as const },
    playfairItalic && {
      name: "Playfair Display",
      data: playfairItalic,
      weight: 400 as const,
      style: "italic" as const,
    },
    montserrat && { name: "Montserrat", data: montserrat, weight: 500 as const, style: "normal" as const },
  ].filter((font) => font !== null);

  const eyebrow = [collection && `Colección ${collection.name}`, material?.short].filter(Boolean).join("  ·  ");
  const nameSize = product.name.length > 22 ? 58 : 66;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: palette.cream }}>
        <div style={{ display: "flex", position: "relative", width: 540, height: 630, background: palette.sand }}>
          {photo && (
            <img
              src={photo}
              alt=""
              width={540}
              height={630}
              style={{ width: 540, height: 630, objectFit: "cover" }}
            />
          )}
        </div>

        <div
          style={{
            display: "flex",
            flex: 1,
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "58px 64px 54px 68px",
            borderLeft: `1px solid ${palette.line}`,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", alignSelf: "flex-start" }}>
            <span
              style={{
                fontFamily: "Playfair Display",
                fontSize: 40,
                letterSpacing: -1.2,
                lineHeight: 1,
                color: palette.bronze,
              }}
            >
              Caro Sáez
            </span>
            <div style={{ display: "flex", alignItems: "center", width: 150, marginTop: 9 }}>
              <div style={{ display: "flex", flex: 1, height: 1, background: palette.gold, opacity: 0.75 }} />
              <div style={{ display: "flex", margin: "0 8px" }}>
                <SparkleMark size={9} color={palette.gold} />
              </div>
              <div style={{ display: "flex", flex: 1, height: 1, background: palette.gold, opacity: 0.75 }} />
            </div>
            <span
              style={{
                fontFamily: "Montserrat",
                fontSize: 10,
                letterSpacing: 6.5,
                marginTop: 9,
                paddingLeft: 6.5,
                color: palette.bronze,
              }}
            >
              JOYAS
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontFamily: "Montserrat",
                fontSize: 13,
                letterSpacing: 4,
                textTransform: "uppercase",
                color: palette.taupe,
              }}
            >
              {eyebrow}
            </span>
            <span
              style={{
                fontFamily: "Playfair Display",
                fontSize: nameSize,
                lineHeight: 1.04,
                letterSpacing: -1.4,
                marginTop: 22,
                color: palette.ink,
              }}
            >
              {product.name}
            </span>
            <span
              style={{
                fontFamily: "Playfair Display",
                fontStyle: "italic",
                fontSize: 25,
                lineHeight: 1.3,
                marginTop: 18,
                color: palette.bronze,
              }}
            >
              {product.tagline}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              paddingTop: 26,
              borderTop: `1px solid ${palette.line}`,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontFamily: "Montserrat", fontSize: 34, letterSpacing: -0.5, color: palette.ink }}>
                {formatPrice(product.price)}
              </span>
              {commerce.interestFreeInstallments && (
                <span style={{ fontFamily: "Montserrat", fontSize: 14, marginTop: 8, color: palette.taupe }}>
                  {`o ${commerce.installments} cuotas sin interés de ${formatPrice(installment(product.price, commerce.installments))}`}
                </span>
              )}
            </div>
            <span
              style={{
                fontFamily: "Montserrat",
                fontSize: 12,
                letterSpacing: 3.5,
                textTransform: "uppercase",
                color: palette.bronze,
              }}
            >
              {domain}
            </span>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
