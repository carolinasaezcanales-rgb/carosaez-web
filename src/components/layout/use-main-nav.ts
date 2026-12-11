"use client";

import { useCatalog } from "@/components/catalog-provider";
import { mainNav, type NavLink } from "@/lib/site";

/**
 * Navegación principal. Con una campaña vigente (Black Friday, Navidad…) agrega su enlace destacado justo después de
 * «Inicio»; al terminar la campaña desaparece solo.
 */
export function useMainNav(): NavLink[] {
  const { campaign } = useCatalog();
  if (!campaign) return mainNav;
  const [home, ...rest] = mainNav;
  return [home, { label: campaign.name, href: campaign.path, accent: true }, ...rest];
}
