"use client";

import { AnimatePresence, motion } from "motion/react";
import { Seal } from "@/components/brand/logo";
import { hasPaymentLogo, PaymentLogo } from "@/components/checkout/payment-logo";

const ease = [0.22, 1, 0.36, 1] as const;

/** Pantalla de transición mientras se crea el pedido y se redirige a la pasarela (o a la confirmación). */
export function ProcessingOverlay({
  show,
  transfer = false,
  gateway,
  gatewayId,
}: {
  show: boolean;
  transfer?: boolean;
  gateway: string;
  /** Id del medio de pago: si tiene logo, se muestra para que la clienta reconozca a dónde va. */
  gatewayId?: string;
}) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="status"
          aria-live="assertive"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease }}
          className="fixed inset-0 z-[80] grid place-items-center bg-cream/95 px-6 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.9, ease, delay: 0.1 }}
            className="flex max-w-sm flex-col items-center text-center"
          >
            <Seal spin className="size-32" />
            <p className="mt-9 font-serif text-[1.85rem] leading-tight text-ink">
              {transfer ? (
                <>
                  Reservando tu <em className="text-bronze">pedido</em>
                </>
              ) : (
                "Llevándote a tu pago"
              )}
            </p>
            <p className="mt-3 text-[0.875rem] text-taupe">
              {transfer ? "Preparando los datos para tu transferencia…" : `Conectando de forma segura con ${gateway}…`}
            </p>
            <div className="relative mt-8 h-px w-48 overflow-hidden bg-line">
              <motion.span
                className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-gold to-transparent"
                animate={{ x: ["-100%", "300%"] }}
                transition={{ duration: 1.4, ease: "easeInOut", repeat: Infinity }}
              />
            </div>
            {!transfer && hasPaymentLogo(gatewayId) && <PaymentLogo id={gatewayId} className="mt-8 h-7 sm:h-8" />}
            <p className="eyebrow mt-8 text-[0.5rem] text-taupe/80">No cierres esta ventana · Conexión segura</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
