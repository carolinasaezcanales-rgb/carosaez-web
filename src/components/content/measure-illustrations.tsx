import { cn } from "@/lib/utils";

/** Ilustración: hilo alrededor del dedo y medición sobre una regla. */
export function ThreadMeasureIllustration({ className }: { className?: string }) {
  const ticks = Array.from({ length: 59 }, (_, index) => index);
  return (
    <svg viewBox="0 0 520 220" role="img" aria-label="Rodea tu dedo con un hilo, marca el punto de unión y mide el largo en una regla" className={cn("h-auto w-full", className)}>
      {/* Dedo */}
      <g fill="none" stroke="var(--color-bronze)" strokeLinecap="round" strokeWidth="1.2">
        <path d="M58 214 L58 74 C58 40 112 40 112 74 L112 214" strokeOpacity="0.55" />
        <path d="M74 60 C78 52 92 52 96 60" strokeOpacity="0.3" />
        <path d="M70 118 C78 122 92 122 100 118" strokeOpacity="0.25" />
      </g>
      {/* Hilo */}
      <path d="M54 156 C54 145 116 145 116 156" fill="none" stroke="var(--color-gold)" strokeWidth="1.5" strokeDasharray="3 4" strokeOpacity="0.7" />
      <path d="M54 156 C54 168 116 168 116 156" fill="none" stroke="var(--color-gold-deep)" strokeWidth="1.8" />
      <path d="M116 156 C132 154 140 164 156 160" fill="none" stroke="var(--color-gold-deep)" strokeWidth="1.5" />
      <circle cx="116" cy="156" r="3.2" fill="var(--color-bronze)" />

      {/* Flecha */}
      <path d="M180 132 L226 132 M218 125 L226 132 L218 139" fill="none" stroke="var(--color-taupe)" strokeOpacity="0.6" strokeLinecap="round" strokeLinejoin="round" />

      {/* Hilo estirado */}
      <line x1="250" y1="104" x2="488" y2="104" stroke="var(--color-gold-deep)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="250" cy="104" r="3.2" fill="var(--color-bronze)" />
      <circle cx="488" cy="104" r="3.2" fill="var(--color-bronze)" />
      <text x="369" y="88" textAnchor="middle" fill="var(--color-ink)" style={{ fontFamily: "var(--font-serif)", fontSize: 17, fontStyle: "italic" }}>
        54 mm
      </text>

      {/* Regla */}
      <rect x="244" y="118" width="268" height="44" rx="2" fill="var(--color-ivory)" stroke="var(--color-beige)" />
      {ticks.map((tick) => {
        const x = 250 + tick * 4.4;
        const major = tick % 10 === 0;
        const mid = tick % 5 === 0;
        return (
          <line key={tick} x1={x} x2={x} y1={118} y2={118 + (major ? 16 : mid ? 11 : 6)} stroke="var(--color-taupe)" strokeOpacity={major ? 0.7 : 0.4} strokeWidth="0.8" />
        );
      })}
      {[0, 10, 20, 30, 40, 50].map((label) => (
        <text key={label} x={250 + label * 4.4} y={152} textAnchor="middle" fill="var(--color-taupe)" style={{ fontFamily: "var(--font-sans)", fontSize: 9 }}>
          {label}
        </text>
      ))}
    </svg>
  );
}

/** Ilustración: diámetro interior de un anillo que ya tienes. */
export function RingDiameterIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 220" role="img" aria-label="Mide el diámetro interior de un anillo de borde a borde" className={cn("h-auto w-full", className)}>
      <circle cx="110" cy="110" r="78" fill="none" stroke="var(--color-gold)" strokeWidth="14" strokeOpacity="0.85" />
      <circle cx="110" cy="110" r="85" fill="none" stroke="var(--color-gold-deep)" strokeWidth="0.8" />
      <circle cx="110" cy="110" r="71" fill="none" stroke="var(--color-gold-deep)" strokeWidth="0.8" />
      <path d="M64 70c4-8 13-15 22-18" fill="none" stroke="var(--color-ivory)" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.8" />
      <g stroke="var(--color-ink)" strokeWidth="1" strokeLinecap="round" fill="none">
        <line x1="42" y1="110" x2="178" y2="110" />
        <path d="M50 104 L42 110 L50 116" />
        <path d="M170 104 L178 110 L170 116" />
      </g>
      <text x="110" y="100" textAnchor="middle" fill="var(--color-ink)" style={{ fontFamily: "var(--font-serif)", fontSize: 15, fontStyle: "italic" }}>
        17,3 mm
      </text>
      <text x="110" y="132" textAnchor="middle" fill="var(--color-taupe)" style={{ fontFamily: "var(--font-sans)", fontSize: 8.5, letterSpacing: "0.2em" }}>
        DIÁMETRO
      </text>
    </svg>
  );
}

/** Ilustración: cinta alrededor de la muñeca. */
export function WristIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 160" role="img" aria-label="Mide el contorno de tu muñeca justo bajo el hueso" className={cn("h-auto w-full", className)}>
      <g fill="none" stroke="var(--color-bronze)" strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round">
        <path d="M20 40 C70 46 120 50 210 44" />
        <path d="M20 122 C70 116 120 112 210 118" />
        <path d="M136 50 C142 46 150 46 154 50" strokeOpacity="0.3" />
      </g>
      <ellipse cx="108" cy="81" rx="14" ry="36" fill="none" stroke="var(--color-gold)" strokeWidth="1.4" strokeDasharray="3 4" strokeOpacity="0.7" />
      <path d="M108 45 C92 45 94 117 108 117" fill="none" stroke="var(--color-gold-deep)" strokeWidth="2" />
      <circle cx="108" cy="45" r="3" fill="var(--color-bronze)" />
      <text x="140" y="90" fill="var(--color-ink)" style={{ fontFamily: "var(--font-serif)", fontSize: 14, fontStyle: "italic" }}>
        + 1,5 cm
      </text>
    </svg>
  );
}
