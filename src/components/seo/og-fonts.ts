/**
 * Fuentes de marca para ImageResponse (íconos y tarjeta Open Graph).
 *
 * Se descargan de Google Fonts como TTF recortado a los caracteres usados (`text=`)
 * y se cachean con "use cache" para que las imágenes se puedan prerenderizar.
 * Si la red falla, devuelve `null` y la imagen se genera con la fuente por defecto.
 */
import { cacheLife } from "next/cache";
import type { ImageResponse } from "next/og";

export type OgFonts = NonNullable<NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]>;

type FontWeight = 400 | 500 | 700;
type FontRequest = { family: string; weight: FontWeight; italic?: boolean; text: string };

async function fetchGoogleFont(family: string, weight: number, italic: boolean, text: string) {
  "use cache";
  cacheLife("max");

  const axis = italic ? `ital,wght@1,${weight}` : `wght@${weight}`;
  const cssUrl = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:${axis}&text=${encodeURIComponent(text)}`;
  const css = await fetch(cssUrl, { signal: AbortSignal.timeout(8000) });
  if (!css.ok) throw new Error(`Google Fonts respondió ${css.status}`);

  const source = (await css.text()).match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
  if (!source) throw new Error("Google Fonts no entregó un TTF");

  const font = await fetch(source, { signal: AbortSignal.timeout(8000) });
  if (!font.ok) throw new Error(`No se pudo descargar ${family}`);
  return font.arrayBuffer();
}

/** Descarga una fuente de Google Fonts; `null` si no está disponible (sin cachear el fallo). */
export async function loadGoogleFont({ family, weight, italic = false, text }: FontRequest) {
  try {
    return await fetchGoogleFont(family, weight, italic, text);
  } catch {
    return null;
  }
}

/** Arma la lista de fuentes válidas para ImageResponse, omitiendo las que no cargaron. */
export function toOgFonts(
  entries: { name: string; data: ArrayBuffer | null; weight: FontWeight; style: "normal" | "italic" }[],
): OgFonts {
  return entries.flatMap(({ name, data, weight, style }) => (data ? [{ name, data, weight, style }] : []));
}
