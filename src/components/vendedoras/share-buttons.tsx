"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { WhatsAppIcon } from "@/components/icons/social";
import { BigButton, type BigVariant } from "@/components/vendedoras/ui";
import { copyText } from "@/components/vendedoras/clipboard";
import { shareMessage } from "@/lib/sellers-copy";

/**
 * Compartir por WhatsApp. En el celular abre la hoja de compartir del teléfono (ahí está WhatsApp);
 * si el navegador no la tiene, copia el mensaje y abre WhatsApp directamente.
 */
export function ShareWhatsAppButton({ link, text, label = "Compartir por WhatsApp", huge, variant = "whatsapp", className }: { link: string; text?: string; label?: string; huge?: boolean; variant?: BigVariant; className?: string }) {
  const message = text ?? shareMessage(link);

  const share = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ text: message });
        return;
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return; // la persona cerró la hoja
      }
    }
    const copied = await copyText(message);
    toast.success(copied ? "Copiamos tu mensaje. Pégalo en WhatsApp." : "Abriendo WhatsApp…");
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <BigButton variant={variant} huge={huge} className={className} onClick={() => void share()}>
      <WhatsAppIcon aria-hidden />
      {label}
    </BigButton>
  );
}

export function CopyLinkButton({ link, label = "Copiar mi enlace", copiedLabel = "¡Enlace copiado!", variant = "outline", className }: { link: string; label?: string; copiedLabel?: string; variant?: BigVariant; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const ok = await copyText(link);
    if (!ok) {
      toast.error("No pudimos copiarlo. Mantén apretado el enlace para copiarlo.");
      return;
    }
    setCopied(true);
    toast.success("Enlace copiado");
    window.setTimeout(() => setCopied(false), 2400);
  };
  return (
    <BigButton variant={variant} className={className} onClick={() => void copy()} aria-live="polite">
      {copied ? <Check aria-hidden strokeWidth={1.6} /> : <Copy aria-hidden strokeWidth={1.4} />}
      {copied ? copiedLabel : label}
    </BigButton>
  );
}
