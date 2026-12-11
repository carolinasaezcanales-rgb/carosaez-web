"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { campaignTheme } from "@/components/campaign/theme";
import { campaignCopy } from "@/components/campaign/copy";
import { useCatalog } from "@/components/catalog-provider";
import { Sparkle } from "@/components/brand/sparkle";
import type { PublicCampaign } from "@/lib/campaign";
import { formatPrice } from "@/lib/format";
import { commerce } from "@/lib/site";

const ease = [0.22, 1, 0.36, 1] as const;

/** Mensaje que rota cada pocos segundos. */
function useRotation(total: number) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (total < 2) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % total), 4800);
    return () => window.clearInterval(timer);
  }, [total]);
  return index % Math.max(1, total);
}

function Rotating({ messages, className }: { messages: string[]; className?: string }) {
  const index = useRotation(messages.length);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={index}
        initial={{ y: 14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -14, opacity: 0 }}
        transition={{ duration: 0.55, ease }}
        className={className}
      >
        {messages[index]}
      </motion.span>
    </AnimatePresence>
  );
}

export function AnnouncementBar() {
  const { freeShippingThreshold, announcement, campaign } = useCatalog();
  if (campaign) return <CampaignBar campaign={campaign} freeShippingThreshold={freeShippingThreshold} />;

  // Con un anuncio propio (Ajustes del admin) pasa primero; el resto de los mensajes se mantiene.
  const messages = [
    ...(announcement ? [announcement] : []),
    `Envío gratis en compras sobre ${formatPrice(freeShippingThreshold)}`,
    "Cada joya llega en su caja de regalo",
    ...(commerce.interestFreeInstallments ? [`Paga en hasta ${commerce.installments} cuotas sin interés`] : []),
    "Acero quirúrgico hipoalergénico · baño de oro 18k",
  ];

  return (
    <div className="relative z-50 bg-ink text-cream/90">
      <div className="container-luxe flex h-9 items-center justify-center overflow-hidden">
        <p className="flex items-center gap-3 text-[0.5625rem] font-medium tracking-[0.3em] uppercase">
          <Sparkle className="size-2 text-gold" />
          <Rotating messages={messages} />
          <Sparkle className="size-2 text-gold" />
        </p>
      </div>
    </div>
  );
}

/**
 * Barra de campaña (Black Friday, Navidad…): el anuncio queda fijo y lleva a las joyas; al lado rotan el plazo, la idea
 * de regalo y cómo funciona. En pantallas angostas solo va el anuncio, en su versión corta.
 */
function CampaignBar({ campaign, freeShippingThreshold }: { campaign: PublicCampaign; freeShippingThreshold: number }) {
  const copy = campaignCopy(campaign);
  const messages = [
    copy.until,
    copy.gifts,
    "La rebaja se aplica sola en tu bolsa",
    `Envío gratis sobre ${formatPrice(freeShippingThreshold)}`,
  ];

  return (
    <div className={`relative z-50 text-cream/90 ${campaignTheme(campaign.theme).bar}`}>
      <Link
        href={campaign.path}
        aria-label={`${campaign.name}: ${copy.claim}. ${copy.until}. Ver las ofertas`}
        className="container-luxe group flex h-10 items-center justify-center gap-3 overflow-hidden text-[0.5625rem] font-medium tracking-[0.2em] uppercase sm:tracking-[0.3em]"
      >
        <Sparkle className="size-2 text-gold" />
        <span className="whitespace-nowrap">
          <strong className="font-semibold text-gold-light">{campaign.name}</strong>
          <span aria-hidden className="mx-2 text-cream/35 sm:mx-3">
            ·
          </span>
          <span className="sm:hidden">{copy.claimShort}</span>
          <span className="max-sm:hidden">{copy.claim}</span>
        </span>
        <span aria-hidden className="text-cream/35 max-lg:hidden">
          |
        </span>
        <span className="relative h-4 w-[19rem] overflow-hidden text-left text-cream/75 max-lg:hidden">
          <Rotating messages={messages} className="absolute inset-0 flex items-center whitespace-nowrap" />
        </span>
        <Sparkle className="size-2 text-gold lg:hidden" />
        <span className="link-underline text-gold-light max-lg:hidden">Ver ofertas</span>
      </Link>
    </div>
  );
}
