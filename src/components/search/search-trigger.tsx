"use client";

import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { useUI } from "@/stores/ui";

type SearchTriggerProps = Omit<ComponentProps<typeof Button>, "onClick"> & {
  /** Muestra la lupa antes del texto. */
  icon?: boolean;
};

/** Botón que abre el buscador global (mismo panel que ⌘K o "/"). */
export function SearchTrigger({ children = "Buscar una joya", icon = true, ...props }: SearchTriggerProps) {
  const openSearch = useUI((state) => state.openSearch);
  return (
    <Button aria-haspopup="dialog" onClick={openSearch} {...props}>
      {icon && <Search strokeWidth={1.3} />}
      {children}
    </Button>
  );
}
