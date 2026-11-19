import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Fila de herramientas sobre una tabla o sección. */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mb-4 flex flex-wrap items-center gap-2.5", className)}>{children}</div>;
}
export function ToolbarSpacer() {
  return <span aria-hidden className="flex-1" />;
}
