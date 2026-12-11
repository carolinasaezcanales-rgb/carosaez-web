import type { CSSProperties } from "react";

/**
 * Nieve sutil sobre la portada de Navidad: copos pequeños que caen lento. Solo CSS (sin scripts) y con
 * posiciones fijas (nada de `Math.random()` en Server Components). Con «reducir movimiento» no se ve.
 */
const FLAKES = [
  { left: 4, size: 3, duration: 15, delay: -2, drift: 1.5, opacity: 0.55 },
  { left: 11, size: 2, duration: 19, delay: -9, drift: -1, opacity: 0.45 },
  { left: 18, size: 4, duration: 13, delay: -5, drift: 2, opacity: 0.6 },
  { left: 26, size: 2, duration: 21, delay: -14, drift: 1, opacity: 0.4 },
  { left: 33, size: 3, duration: 16, delay: -11, drift: -2, opacity: 0.5 },
  { left: 41, size: 2, duration: 18, delay: -3, drift: 1.5, opacity: 0.45 },
  { left: 48, size: 3, duration: 14, delay: -8, drift: -1.5, opacity: 0.55 },
  { left: 56, size: 2, duration: 20, delay: -16, drift: 2, opacity: 0.4 },
  { left: 63, size: 4, duration: 17, delay: -6, drift: -1, opacity: 0.5 },
  { left: 71, size: 2, duration: 22, delay: -12, drift: 1, opacity: 0.4 },
  { left: 78, size: 3, duration: 15, delay: -1, drift: -2, opacity: 0.5 },
  { left: 86, size: 2, duration: 19, delay: -10, drift: 1.5, opacity: 0.45 },
  { left: 93, size: 3, duration: 16, delay: -7, drift: -1, opacity: 0.55 },
] as const;

export function Snowfall({ className }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`}>
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className="absolute -top-4 animate-snowfall rounded-full bg-cream blur-[0.5px]"
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              animationDelay: `${flake.delay}s`,
              "--snow-duration": `${flake.duration}s`,
              "--snow-drift": `${flake.drift}rem`,
              "--snow-opacity": flake.opacity,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
