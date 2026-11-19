import type { ReactNode } from "react";
import { PanelShell } from "@/components/vendedoras/panel-shell";

/** Todo el panel es privado: cada página exige la sesión con `requireSeller()` bajo su propio <Suspense>. */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return <PanelShell>{children}</PanelShell>;
}
