"use client";

import { RefreshCw, ShoppingBag } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { goToPayment } from "@/components/checkout/webpay-redirect";
import { Button, ButtonLink } from "@/components/ui/button";
import { retryPayment } from "@/lib/actions/checkout";
import { whatsappLink } from "@/lib/site";
import { useCheckout } from "@/stores/checkout";

export type FailureReason = "anulado" | "timeout" | "rechazado" | "expirado" | "verificando" | "error";

/** `gateway` = pasarela del pedido («Webpay», «Mercado Pago»); sin pedido a la vista el texto no nombra ninguna. */
const copy: Record<FailureReason, { title: React.ReactNode; text: string | ((gateway?: string) => string) }> = {
  anulado: {
    title: (
      <>
        Cancelaste el <em className="text-bronze">pago</em>
      </>
    ),
    text: "No se realizó ningún cargo. Tus joyas siguen en tu bolsa por si quieres intentarlo de nuevo.",
  },
  timeout: {
    title: (
      <>
        Se acabó el <em className="text-bronze">tiempo</em>
      </>
    ),
    text: "El formulario de pago estuvo abierto demasiado tiempo y se cerró por seguridad. No se realizó ningún cargo.",
  },
  rechazado: {
    title: (
      <>
        No pudimos <em className="text-bronze">procesar</em> el pago
      </>
    ),
    text: (gateway) =>
      `${gateway ? `Tu banco o ${gateway} rechazó` : "Tu banco o la pasarela de pago rechazó"} la transacción. No se realizó ningún cargo. Puedes intentarlo con otra tarjeta o medio de pago.`,
  },
  expirado: {
    title: (
      <>
        Este pedido <em className="text-bronze">expiró</em>
      </>
    ),
    text: "Tu pedido ya no estaba reservado cuando llegó el pago, así que lo devolvimos automáticamente. Si ves un cargo, se revertirá en los próximos días.",
  },
  verificando: {
    title: (
      <>
        Estamos <em className="text-bronze">verificando</em> tu pago
      </>
    ),
    text: "No pudimos confirmar tu pago todavía. Antes de volver a pagar, espera unos minutos: si el cobro se realizó, recibirás un correo de confirmación. Si no llega, escríbenos y lo resolvemos.",
  },
  error: {
    title: (
      <>
        Algo salió <em className="text-bronze">mal</em>
      </>
    ),
    text: "No pudimos completar el pago. Tu bolsa sigue guardada y no se realizó ningún cargo.",
  },
};

export function PaymentFailedView({ reason, orderNumber, gateway }: { reason: FailureReason; orderNumber?: string; gateway?: string }) {
  const router = useRouter();
  const setLastOrder = useCheckout((state) => state.setLastOrder);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const { title } = copy[reason];
  const entry = copy[reason].text;
  const text = typeof entry === "function" ? entry(gateway) : entry;

  const retry = () => {
    if (!orderNumber) return;
    setMessage(null);
    startTransition(async () => {
      const result = await retryPayment(orderNumber);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setLastOrder(result.orderNumber);
      goToPayment(result.redirect, router.push);
    });
  };

  return (
    <div className="container-luxe flex flex-1 flex-col items-center justify-center py-24 text-center">
      <motion.span
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="grid size-20 place-items-center rounded-full border border-line"
      >
        <Sparkle className="size-5 text-gold" />
      </motion.span>
      <p className="eyebrow mt-8 text-taupe">Pago no completado</p>
      <h1 className="mt-4 font-serif text-display-sm text-ink">{title}</h1>
      <p role="status" className="mt-4 max-w-md text-[0.9rem] leading-relaxed text-taupe">
        {text}
      </p>
      {orderNumber && <p className="mt-3 text-[0.75rem] text-taupe">Pedido {orderNumber}</p>}
      {message && (
        <p role="alert" className="mt-5 max-w-md rounded-[3px] border border-[#b5654f]/30 bg-[#b5654f]/[0.06] px-4 py-3 text-[0.8125rem] text-[#a2533f]">
          {message}
        </p>
      )}
      <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
        {orderNumber && reason !== "expirado" && (
          <Button size="lg" onClick={retry} disabled={pending} className={pending ? "opacity-70" : undefined}>
            <RefreshCw strokeWidth={1.3} />
            {pending ? "Conectando…" : reason === "verificando" ? "Pagar de nuevo" : "Reintentar el pago"}
          </Button>
        )}
        <ButtonLink href="/carrito" variant="outline" size="lg">
          <ShoppingBag strokeWidth={1.3} /> Volver a mi bolsa
        </ButtonLink>
      </div>
      <a
        href={whatsappLink(`Hola Caro Sáez, tuve un problema con el pago${orderNumber ? ` de mi pedido ${orderNumber}` : ""}`)}
        target="_blank"
        rel="noreferrer"
        className="eyebrow mt-8 text-[0.5625rem] text-taupe link-underline hover:text-ink"
      >
        ¿Necesitas ayuda? Escríbenos
      </a>
    </div>
  );
}
