import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Cinta infinita; se pausa al pasar el cursor. Respeta prefers-reduced-motion vía CSS global. */
export function Marquee({
  children,
  duration = 40,
  className,
  trackClassName,
}: {
  children: ReactNode;
  duration?: number;
  className?: string;
  trackClassName?: string;
}) {
  return (
    <div className={cn("group flex overflow-hidden mask-fade-x", className)}>
      <div
        className="flex w-max animate-marquee group-hover:[animation-play-state:paused]"
        style={{ "--marquee-duration": `${duration}s` } as CSSProperties}
      >
        <div className={cn("flex shrink-0 items-center", trackClassName)}>{children}</div>
        <div aria-hidden className={cn("flex shrink-0 items-center", trackClassName)}>
          {children}
        </div>
      </div>
    </div>
  );
}
