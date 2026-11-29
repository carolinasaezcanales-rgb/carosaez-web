import Image, { type StaticImageData } from "next/image";
import mercadoPago from "@/assets/payments/mercado-pago.png";
import webpayPlus from "@/assets/payments/webpay-plus.svg";
import { cn } from "@/lib/utils";

/**
 * Logos oficiales de los medios de pago (archivos de Transbank y de Mercado Pago, sin modificar).
 * Se sirven tal cual, sin pasar por el optimizador de imágenes: pesan 28 KB y 4 KB.
 */
const logos: Record<string, { src: StaticImageData; alt: string; size: string }> = {
  webpay: { src: webpayPlus as StaticImageData, alt: "Webpay Plus, de Transbank", size: "h-[1.45rem] sm:h-[1.65rem]" },
  mercadopago: { src: mercadoPago, alt: "Mercado Pago", size: "h-[1.5rem] sm:h-[1.7rem]" },
};

export const hasPaymentLogo = (id: string | undefined) => Boolean(id && id in logos);

export function PaymentLogo({ id, className }: { id: string | undefined; className?: string }) {
  const logo = id ? logos[id] : undefined;
  if (!logo) return null;
  return <Image src={logo.src} alt={logo.alt} unoptimized draggable={false} className={cn("block w-auto shrink-0 select-none", logo.size, className)} />;
}
