import { ImageResponse } from "next/og";
import { MonogramArt, SERIF, loadMonogramFont } from "@/components/seo/brand-art";
import { toOgFonts } from "@/components/seo/og-fonts";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ícono para la pantalla de inicio de iOS: monograma C|S con el aro del sello. */
export default async function AppleIcon() {
  const serif = await loadMonogramFont();
  return new ImageResponse(<MonogramArt size={size.width} ring />, {
    ...size,
    fonts: toOgFonts([{ name: SERIF, data: serif, weight: 400, style: "normal" }]),
  });
}
