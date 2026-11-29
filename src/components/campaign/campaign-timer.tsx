"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Left = { days: number; hours: number; minutes: number; seconds: number };

function timeLeft(end: number, now: number): Left | null {
  const total = Math.floor((end - now) / 1000);
  if (total <= 0) return null;
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

const two = (value: number) => String(value).padStart(2, "0");

/**
 * Cuenta regresiva de la campaña en días, horas, minutos y segundos. El reloj solo se lee en el navegador
 * (no entra al prerender): hasta entonces las casillas muestran «––» y ocupan el mismo espacio, sin saltos.
 * Al llegar a cero deja de mostrarse.
 */
export function CampaignTimer({ endsAt, label, className }: { endsAt: string; label: string; className?: string }) {
  const [left, setLeft] = useState<Left | null | undefined>(undefined);

  useEffect(() => {
    const end = Date.parse(endsAt);
    const tick = () => setLeft(timeLeft(end, Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [endsAt]);

  if (left === null) return null;
  const cells = [
    { unit: "días", value: left ? two(left.days) : "––" },
    { unit: "horas", value: left ? two(left.hours) : "––" },
    { unit: "min", value: left ? two(left.minutes) : "––" },
    { unit: "seg", value: left ? two(left.seconds) : "––" },
  ];
  const spoken = left
    ? `Quedan ${left.days} ${left.days === 1 ? "día" : "días"} y ${left.hours} ${left.hours === 1 ? "hora" : "horas"}`
    : undefined;

  return (
    <div className={className}>
      <p className="eyebrow text-[0.5625rem] text-gold-light sm:text-[0.625rem]">{label}</p>
      {/* Los segundos cambian cada segundo: a los lectores de pantalla se les da el resumen, no cada tic. */}
      <div role="timer" aria-label={spoken} className="mt-2.5 grid grid-cols-4 gap-2">
        {cells.map(({ unit, value }, index) => (
          <div
            key={unit}
            aria-hidden
            className={cn(
              "flex flex-col items-center rounded-[2px] border border-gold/35 bg-cream/[0.04] px-1 pt-2.5 pb-2",
              index === 3 && "border-gold/20",
            )}
          >
            <span className={cn("font-serif text-[1.75rem] leading-none tabular-nums sm:text-[2rem]", index === 3 ? "text-gold-light" : "text-cream")}>
              {value}
            </span>
            <span className="eyebrow mt-1.5 text-[0.5rem] text-gold-light/85">{unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
