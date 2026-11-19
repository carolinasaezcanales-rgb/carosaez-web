"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { Sparkle } from "@/components/brand/sparkle";
import { formatPrice } from "@/lib/format";
import { commerce } from "@/lib/site";

export function AnnouncementBar() {
  const [index, setIndex] = useState(0);
  const { freeShippingThreshold, announcement } = useCatalog();
  // Con un anuncio propio (Ajustes del admin) pasa primero; el resto de los mensajes se mantiene.
  const messages = [
    ...(announcement ? [announcement] : []),
    `Envío gratis en compras sobre ${formatPrice(freeShippingThreshold)}`,
    "Cada joya llega en su caja de regalo",
    ...(commerce.interestFreeInstallments ? [`Paga en hasta ${commerce.installments} cuotas sin interés`] : []),
    "Acero quirúrgico hipoalergénico · baño de oro 18k",
  ];

  useEffect(() => {
    const total = messages.length;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % total), 4800);
    return () => window.clearInterval(timer);
  }, [messages.length]);

  return (
    <div className="relative z-50 bg-ink text-cream/90">
      <div className="container-luxe flex h-9 items-center justify-center overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={index}
            initial={{ y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -14, opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-3 text-[0.5625rem] font-medium tracking-[0.3em] uppercase"
          >
            <Sparkle className="size-2 text-gold" />
            {messages[index % messages.length]}
            <Sparkle className="size-2 text-gold" />
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
