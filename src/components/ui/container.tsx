import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Contenedor de ancho máximo con márgenes fluidos (max 92rem). */
export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("container-luxe", className)} {...props} />;
}
