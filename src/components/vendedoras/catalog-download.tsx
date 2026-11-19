"use client";

import { FileDown } from "lucide-react";
import { useState } from "react";
import { BigButton, Notice, Spinner, type BigVariant } from "@/components/vendedoras/ui";

/** Descarga el catálogo PDF personalizado con estado de carga claro (puede tardar unos segundos la primera vez). */
export function CatalogDownloadButton({ slug, label = "Descargar mi catálogo PDF", variant = "outline", className }: { slug: string; label?: string; variant?: BigVariant; className?: string }) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");

  const download = async () => {
    setState("loading");
    try {
      const response = await fetch("/api/vendedoras/catalogo", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Catalogo-CaroSaez-${slug}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState("done");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="space-y-3">
      <BigButton variant={variant} className={className} onClick={() => void download()} disabled={state === "loading"} aria-busy={state === "loading"}>
        {state === "loading" ? <Spinner /> : <FileDown aria-hidden strokeWidth={1.4} />}
        {state === "loading" ? "Preparando tu catálogo…" : label}
      </BigButton>
      {state === "done" && <Notice tone="ok">Listo. Busca el archivo en tus descargas y envíalo por WhatsApp.</Notice>}
      {state === "error" && <Notice tone="error">No pudimos preparar tu catálogo ahora. Inténtalo de nuevo en un momento.</Notice>}
    </div>
  );
}
