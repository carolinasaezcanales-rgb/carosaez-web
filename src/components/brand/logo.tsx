import { Sparkle } from "@/components/brand/sparkle";
import { cn } from "@/lib/utils";

type WordmarkProps = {
  className?: string;
  /** Muestra la línea con estrella y "JOYAS" bajo el nombre. */
  withTagline?: boolean;
};

/** Logotipo principal: "Caro Sáez" + ornamento + "JOYAS". Escala con font-size. */
export function Wordmark({ className, withTagline = true }: WordmarkProps) {
  return (
    <span
      className={cn("inline-flex flex-col items-center leading-none text-bronze", className)}
      aria-label="Caro Sáez Joyas"
      role="img"
    >
      <span aria-hidden className="font-serif text-[1em] font-normal tracking-[-0.03em] whitespace-nowrap">
        Caro Sáez
      </span>
      {withTagline && (
        <>
          <span aria-hidden className="mt-[0.16em] flex w-[78%] items-center gap-[0.22em] text-gold">
            <span className="h-px flex-1 bg-current opacity-70" />
            <Sparkle className="size-[0.22em]" />
            <span className="h-px flex-1 bg-current opacity-70" />
          </span>
          <span
            aria-hidden
            className="mt-[0.18em] pl-[0.62em] font-sans text-[0.2em] font-medium tracking-[0.62em]"
          >
            JOYAS
          </span>
        </>
      )}
    </span>
  );
}

/** Monograma C|S con estrella bajo la barra. */
export function Monogram({ className }: { className?: string }) {
  return (
    <span
      className={cn("relative inline-flex items-center leading-none text-bronze", className)}
      aria-label="Caro Sáez"
      role="img"
    >
      <span aria-hidden className="font-serif text-[1em]">
        C
      </span>
      <span aria-hidden className="relative mx-[0.14em] inline-block h-[1.05em] w-px bg-current opacity-70">
        <Sparkle className="absolute -bottom-[0.32em] left-1/2 size-[0.3em] -translate-x-1/2 text-gold" />
      </span>
      <span aria-hidden className="font-serif text-[1em]">
        S
      </span>
    </span>
  );
}

/** Sello circular "CARO SÁEZ · JOYAS" con monograma, para packaging y detalles. */
export function Seal({ className, spin = false }: { className?: string; spin?: boolean }) {
  return (
    <svg
      viewBox="0 0 200 200"
      className={cn("size-28 text-bronze", className)}
      role="img"
      aria-label="Sello Caro Sáez Joyas"
    >
      <defs>
        <path id="seal-top" d="M 30 100 A 70 70 0 0 1 170 100" />
        <path id="seal-bottom" d="M 22 100 A 78 78 0 0 0 178 100" />
      </defs>
      <circle cx="100" cy="100" r="96" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.75" />
      <g className={cn(spin && "origin-center animate-spin-slow")}>
        <text
          fill="currentColor"
          style={{ fontFamily: "var(--font-sans)", fontSize: 13, letterSpacing: "0.42em", fontWeight: 500 }}
        >
          <textPath href="#seal-top" startOffset="50%" textAnchor="middle">
            CARO SÁEZ
          </textPath>
        </text>
        <text
          fill="currentColor"
          style={{ fontFamily: "var(--font-sans)", fontSize: 11, letterSpacing: "0.5em", fontWeight: 500 }}
        >
          <textPath href="#seal-bottom" startOffset="50%" textAnchor="middle">
            JOYAS
          </textPath>
        </text>
      </g>
      <text
        x="100"
        y="112"
        textAnchor="middle"
        fill="currentColor"
        style={{ fontFamily: "var(--font-serif)", fontSize: 38 }}
      >
        C
        <tspan dx="10" fillOpacity="0.6">
          |
        </tspan>
        <tspan dx="10">S</tspan>
      </text>
      <path
        d="M100 124c.3 3.2 2.8 5.7 6 6-3.2.3-5.7 2.8-6 6-.3-3.2-2.8-5.7-6-6 3.2-.3 5.7-2.8 6-6Z"
        className="text-gold"
        fill="currentColor"
      />
      <path d="M22 100c.25 2.6 2.4 4.75 5 5-2.6.25-4.75 2.4-5 5-.25-2.6-2.4-4.75-5-5 2.6-.25 4.75-2.4 5-5Z" fill="currentColor" transform="translate(0,-5)" />
      <path d="M178 100c.25 2.6 2.4 4.75 5 5-2.6.25-4.75 2.4-5 5-.25-2.6-2.4-4.75-5-5 2.6-.25 4.75-2.4 5-5Z" fill="currentColor" transform="translate(0,-5)" />
    </svg>
  );
}
