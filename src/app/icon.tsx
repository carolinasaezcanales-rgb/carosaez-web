import { ImageResponse } from "next/og";
import { MonogramArt, SERIF, loadMonogramFont } from "@/components/seo/brand-art";
import { toOgFonts } from "@/components/seo/og-fonts";

const sizes = { "32": 32, "48": 48, "192": 192, "512": 512 } as const;
type IconId = keyof typeof sizes;

/**
 * Favicon (32 y 48 px; Google exige múltiplos de 48 px para el favicon en resultados de búsqueda) e íconos de
 * instalación (192 y 512 px, aptos para "maskable": el aro y las letras caen dentro del 80 % central):
 * /icon/32, /icon/48, /icon/192, /icon/512. El /favicon.ico multi-tamaño sale de scripts/branding/make-favicon.mts.
 */
export function generateImageMetadata() {
  return (Object.keys(sizes) as IconId[]).map((id) => ({
    id,
    contentType: "image/png",
    size: { width: sizes[id], height: sizes[id] },
  }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const key = String(await id);
  const size = key in sizes ? sizes[key as IconId] : 32;
  const ring = size >= 128;
  const weight = ring ? 400 : 700;
  const serif = await loadMonogramFont(weight);

  return new ImageResponse(<MonogramArt size={size} ring={ring} />, {
    width: size,
    height: size,
    fonts: toOgFonts([{ name: SERIF, data: serif, weight, style: "normal" }]),
  });
}
