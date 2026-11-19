/**
 * Piezas de marca para ImageResponse (Satori): solo flexbox y estilos en línea.
 * Colores tomados de la paleta del brand board.
 */
import { loadGoogleFont } from "@/components/seo/og-fonts";

export const brandColors = {
  cream: "#faf7f2",
  ivory: "#fffdf9",
  blush: "#f2e4dc",
  sand: "#f3ebe1",
  gold: "#c9a964",
  bronze: "#87674a",
  taupe: "#7a6e60",
} as const;

export const SERIF = "Playfair Display";
export const SANS = "Montserrat";

/** Estrella de cuatro puntas de la marca. */
export function SparkleArt({ size, color = brandColors.gold }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M12 0c.55 6.3 5.7 11.45 12 12-6.3.55-11.45 5.7-12 12-.55-6.3-5.7-11.45-12-12C6.3 11.45 11.45 6.3 12 0Z" />
    </svg>
  );
}

/**
 * Carga Playfair Display solo con las letras del monograma.
 * En el favicon se usa un peso mayor (tamaño óptico) para que se lea a 16–32 px.
 */
export function loadMonogramFont(weight: 400 | 700 = 400) {
  return loadGoogleFont({ family: SERIF, weight, text: "CS" });
}

/**
 * Monograma C|S en bronce sobre crema, con la estrella bajo la barra (como en el brand board).
 * `ring` dibuja el aro fino dorado del sello; se omite en tamaños de favicon.
 */
export function MonogramArt({ size, ring }: { size: number; ring: boolean }) {
  const fontSize = Math.round(size * (ring ? 0.4 : 0.56));
  const barHeight = Math.round(fontSize * (ring ? 0.98 : 0.86));
  const barWidth = Math.max(1, Math.round(size / 150));
  const gap = ring ? Math.round(fontSize * 0.1) : 1;
  const star = Math.max(5, Math.round(fontSize * 0.26));
  // Con aro: cajas iguales a cada lado para que la barra (y su estrella) caiga en el eje central.
  // En el favicon cada píxel cuenta, así que las letras usan su ancho natural.
  // (Satori no admite `width: undefined`, por eso se omite la propiedad.)
  const letterBox = ring ? { width: Math.round(fontSize * 0.74) } : {};

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: brandColors.cream,
        backgroundImage: `radial-gradient(circle at 50% 38%, ${brandColors.ivory} 0%, ${brandColors.cream} 55%, ${brandColors.sand} 100%)`,
      }}
    >
      {ring && (
        <div
          style={{
            position: "absolute",
            top: Math.round(size * 0.14),
            left: Math.round(size * 0.14),
            width: Math.round(size * 0.72),
            height: Math.round(size * 0.72),
            borderRadius: "50%",
            border: `${Math.max(1, Math.round(size / 180))}px solid ${brandColors.gold}`,
            opacity: 0.75,
          }}
        />
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          color: brandColors.bronze,
          fontFamily: SERIF,
          fontSize,
          lineHeight: 1,
          // Compensa la estrella bajo la barra para centrar ópticamente el conjunto.
          marginTop: ring ? -Math.round(star * 0.4) : 0,
        }}
      >
        <div style={{ display: "flex", justifyContent: "flex-end", ...letterBox }}>C</div>
        <div
          style={{
            position: "relative",
            display: "flex",
            justifyContent: "center",
            width: barWidth,
            height: barHeight,
            margin: `0 ${gap}px`,
          }}
        >
          <div style={{ width: barWidth, height: barHeight, background: brandColors.bronze, opacity: ring ? 0.7 : 0.85 }} />
          {size >= 64 && (
            <div
              style={{
                position: "absolute",
                bottom: -Math.round(star * 0.75),
                left: Math.round((barWidth - star) / 2),
                display: "flex",
              }}
            >
              <SparkleArt size={star} />
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-start", ...letterBox }}>S</div>
      </div>
    </div>
  );
}
