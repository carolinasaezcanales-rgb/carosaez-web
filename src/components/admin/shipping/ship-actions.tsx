"use client";

import { Loader2, RefreshCw, Tag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { syncTracking } from "./api";
import { BatchLabelDialog } from "./batch-dialog";

/** Acciones de cabecera de /admin/envios: generar en lote y sincronizar el seguimiento. */
export function ShipActions({ pending }: { pending: string[] }) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const sync = async () => {
    setSyncing(true);
    const res = await syncTracking();
    setSyncing(false);
    if (res.ok) {
      toast.success(
        res.updated
          ? `Seguimiento actualizado en ${res.updated} envío${res.updated === 1 ? "" : "s"}.`
          : res.checked
            ? `Revisamos ${res.checked} envío${res.checked === 1 ? "" : "s"}: no hay novedades.`
            : "No hay envíos en camino que revisar.",
      );
      if (res.incidents) toast.warning(`${res.incidents} envío${res.incidents === 1 ? "" : "s"} con incidencia: revísalo${res.incidents === 1 ? "" : "s"} en «Con incidencias».`, { duration: 9000 });
      router.refresh();
    } else toast.error(res.error ?? "No pudimos actualizar el seguimiento.");
  };
  return (
    <>
      <BatchLabelDialog
        orders={pending}
        trigger={
          <Button variant="gold" size="sm" disabled={pending.length === 0} title={pending.length === 0 ? "No hay etiquetas pendientes" : undefined}>
            <Tag /> Generar etiquetas pendientes{pending.length > 0 && ` (${pending.length})`}
          </Button>
        }
      />
      <Button variant="outline" size="sm" onClick={sync} disabled={syncing}>
        {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sincronizar seguimiento
      </Button>
    </>
  );
}
