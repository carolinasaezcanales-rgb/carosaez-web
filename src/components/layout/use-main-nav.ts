"use client";

import { useCatalog } from "@/components/catalog-provider";
import { mainNav, type NavLink } from "@/lib/site";

/** Ruta de la página de la campaña (misma que `CAMPAIGN_PATH`; aquí va el literal para no traer componentes de servidor). */
const CAMPAIGN_HREF = "/black-friday";

/**
 * Navegación principal. Con una campaña vigente (Black Friday) agrega su enlace destacado justo después de
 * «Inicio»; al terminar la campaña desaparece solo.
 */
export function useMainNav(): NavLink[] {
  const { campaign } = useCatalog();
  if (!campaign) return mainNav;
  const [home, ...rest] = mainNav;
  return [home, { label: campaign.name, href: CAMPAIGN_HREF, accent: true }, ...rest];
}
