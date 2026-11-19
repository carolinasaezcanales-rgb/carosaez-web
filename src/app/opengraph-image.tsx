import { ImageResponse } from "next/og";
import { SANS, SERIF, SparkleArt, brandColors } from "@/components/seo/brand-art";
import { loadGoogleFont, toOgFonts } from "@/components/seo/og-fonts";
import { site } from "@/lib/site";

export const alt = `${site.name}: ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const WORDMARK = "Caro Sáez";
const EYEBROW = "PLATA 925 · BAÑO DE ORO 18K · ACERO QUIRÚRGICO";
const LABEL = "JOYAS";
const domain = new URL(site.url).host.toUpperCase();

/** Tarjeta para compartir: crema, wordmark serif, línea con estrella, "JOYAS" y la promesa de marca. */
export default async function OpengraphImage() {
  const [serif, serifItalic, sans] = await Promise.all([
    loadGoogleFont({ family: SERIF, weight: 400, text: WORDMARK }),
    loadGoogleFont({ family: SERIF, weight: 400, italic: true, text: site.tagline }),
    loadGoogleFont({ family: SANS, weight: 500, text: `${EYEBROW}${LABEL}${domain}` }),
  ]);

  const frame = (inset: number, opacity: number) => (
    <div
      style={{
        position: "absolute",
        top: inset,
        left: inset,
        right: inset,
        bottom: inset,
        display: "flex",
        border: `1px solid ${brandColors.gold}`,
        opacity,
      }}
    />
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: brandColors.cream,
          backgroundImage: `radial-gradient(ellipse 70% 80% at 50% 42%, ${brandColors.ivory} 0%, ${brandColors.cream} 48%, ${brandColors.blush} 100%)`,
          color: brandColors.bronze,
          fontFamily: SANS,
        }}
      >
        {frame(30, 0.55)}
        {frame(38, 0.25)}

        <div style={{ display: "flex", fontSize: 15, letterSpacing: 5.5, color: brandColors.taupe }}>{EYEBROW}</div>

        <div
          style={{
            display: "flex",
            marginTop: 34,
            fontFamily: SERIF,
            fontSize: 164,
            lineHeight: 1,
            letterSpacing: -5,
            color: brandColors.bronze,
          }}
        >
          {WORDMARK}
        </div>

        <div style={{ display: "flex", alignItems: "center", marginTop: 26, gap: 16 }}>
          <div style={{ width: 170, height: 1, background: brandColors.gold, opacity: 0.75 }} />
          <SparkleArt size={20} />
          <div style={{ width: 170, height: 1, background: brandColors.gold, opacity: 0.75 }} />
        </div>

        <div style={{ display: "flex", marginTop: 22, paddingLeft: 18, fontSize: 24, letterSpacing: 18 }}>{LABEL}</div>

        <div
          style={{
            display: "flex",
            marginTop: 46,
            fontFamily: SERIF,
            fontStyle: "italic",
            fontSize: 34,
            color: brandColors.taupe,
          }}
        >
          {site.tagline}
        </div>

        <div
          style={{
            position: "absolute",
            bottom: 62,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            fontSize: 13,
            letterSpacing: 6,
            color: brandColors.taupe,
          }}
        >
          {domain}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: toOgFonts([
        { name: SERIF, data: serif, weight: 400, style: "normal" },
        { name: SERIF, data: serifItalic, weight: 400, style: "italic" },
        { name: SANS, data: sans, weight: 500, style: "normal" },
      ]),
    },
  );
}
