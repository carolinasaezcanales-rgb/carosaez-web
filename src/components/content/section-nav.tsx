"use client";

import { useLenis } from "lenis/react";
import { motion } from "motion/react";
import { useEffect, useId, useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

export type SectionNavItem = { id: string; label: string; meta?: string };

const ease = [0.22, 1, 0.36, 1] as const;

/** Sección activa según el scroll: la última cuyo inicio ya cruzó el 35% superior de la pantalla. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | undefined>(ids[0]);
  const key = ids.join("|");

  useEffect(() => {
    const list = key.split("|").filter(Boolean);
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.35;
      let current = list[0];
      for (const id of list) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [key]);

  return [active, setActive] as const;
}

/**
 * Navegación de anclas dentro de una página, con indicador de sección activa.
 * `list`: columna lateral (escritorio). `chips`: fila desplazable (móvil).
 * Las secciones de destino deben tener `id`, `tabIndex={-1}` y `scroll-mt-*`.
 */
export function SectionNav({
  items,
  label = "En esta página",
  title,
  variant = "list",
  numbered = false,
  className,
}: {
  items: SectionNavItem[];
  label?: string;
  /** Título visible sobre la lista (solo variante `list`). */
  title?: string;
  variant?: "list" | "chips";
  numbered?: boolean;
  className?: string;
}) {
  const [active, setActive] = useActiveSection(items.map((item) => item.id));
  const lenis = useLenis();
  const indicatorId = useId();

  const navigate = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    setActive(id);
    if (lenis) {
      lenis.scrollTo(target, { duration: 1.2 });
    } else {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
    window.history.replaceState(window.history.state, "", `#${id}`);
    target.focus({ preventScroll: true });
  };

  if (items.length === 0) return null;

  if (variant === "chips") {
    return (
      <nav aria-label={label} className={cn("no-scrollbar -mx-5 overflow-x-auto px-5", className)}>
        <ul className="flex w-max gap-2">
          {items.map((item) => {
            const current = active === item.id;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  onClick={(event) => navigate(event, item.id)}
                  aria-current={current ? "location" : undefined}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[0.75rem] whitespace-nowrap transition-colors duration-300",
                    current ? "border-ink bg-ink text-cream" : "border-line bg-ivory/60 text-ink hover:border-beige",
                  )}
                >
                  {item.label}
                  {item.meta && (
                    <span className={cn("tabular-nums", current ? "text-cream/60" : "text-taupe/70")}>{item.meta}</span>
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={label} className={className}>
      {title && <p className="eyebrow text-[0.625rem] text-taupe">{title}</p>}
      <ul className={cn("relative border-l border-line", title && "mt-6")}>
        {items.map((item, index) => {
          const current = active === item.id;
          return (
            <li key={item.id} className="relative">
              {current && (
                <motion.span
                  layoutId={`section-nav-${indicatorId}`}
                  aria-hidden
                  className="absolute inset-y-1 -left-px w-px bg-gold"
                  transition={{ duration: 0.6, ease }}
                />
              )}
              <a
                href={`#${item.id}`}
                onClick={(event) => navigate(event, item.id)}
                aria-current={current ? "location" : undefined}
                className={cn(
                  "flex items-baseline gap-3 py-2.5 pl-5 text-[0.8125rem] leading-snug transition-colors duration-300",
                  current ? "text-ink" : "text-taupe hover:text-ink",
                )}
              >
                {numbered && (
                  <span className={cn("w-5 shrink-0 font-serif text-[0.8125rem] italic tabular-nums", current ? "text-bronze" : "text-taupe/70")}>
                    {String(index + 1).padStart(2, "0")}
                  </span>
                )}
                <span className="flex-1">{item.label}</span>
                {item.meta && <span className="text-[0.6875rem] text-taupe/70 tabular-nums">{item.meta}</span>}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
