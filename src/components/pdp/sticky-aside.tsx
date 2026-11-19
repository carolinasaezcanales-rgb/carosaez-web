"use client";

import { useMotionValueEvent, useScroll } from "motion/react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Columna fija (sticky) en escritorio que acompaña al encabezado del sitio:
 * cuando el header se oculta al bajar, el panel sube con suavidad; cuando
 * reaparece al subir, el panel le deja espacio.
 */
export function StickyAside({ children, className }: { children: ReactNode; className?: string }) {
  const { scrollY } = useScroll();
  const [headerHidden, setHeaderHidden] = useState(false);

  // Misma regla que SiteHeader: se oculta al bajar pasados 260px.
  useMotionValueEvent(scrollY, "change", (current) => {
    const previous = scrollY.getPrevious() ?? 0;
    setHeaderHidden(current > 260 && current > previous);
  });

  return (
    <div
      data-header-hidden={headerHidden || undefined}
      className={cn(
        "lg:sticky lg:top-[9.75rem] lg:transition-[top] lg:duration-[550ms] lg:ease-luxe lg:data-header-hidden:top-10",
        className,
      )}
    >
      {children}
    </div>
  );
}
