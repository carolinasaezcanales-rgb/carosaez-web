import { FlaskConical, PlugZap, Unplug } from "lucide-react";
import { Badge } from "@/components/admin/ui/badge";
import { modeMeta, type IntegrationMode } from "./model";

/** Insignia del modo de Chilexpress: prueba, simulado o producción. */
export function ModeBadge({ mode, short }: { mode: IntegrationMode; short?: boolean }) {
  const m = modeMeta[mode];
  const Icon = mode === "test" ? FlaskConical : mode === "production" ? PlugZap : Unplug;
  const label = short && mode === "test" ? "Prueba" : m.label;
  return (
    <Badge tone={m.tone} dot={false} className={mode === "test" ? "font-semibold tracking-wide" : undefined}>
      <Icon aria-hidden className="size-3" strokeWidth={1.6} />
      {label}
    </Badge>
  );
}
