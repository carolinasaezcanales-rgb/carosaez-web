import type { PublicCampaign } from "@/lib/campaign";

/** Textos de la campaña vigente, en un solo lugar para que barra, banner y bolsa digan lo mismo. */
export function campaignCopy(campaign: PublicCampaign) {
  return {
    /** «Toda la tienda hasta 30% de descuento» */
    claim: `Toda la tienda hasta ${campaign.maxPercent}% de descuento`,
    /** Versión corta para pantallas angostas. */
    claimShort: `Hasta ${campaign.maxPercent}% en toda la tienda`,
    until: `Hasta el ${campaign.endsLabel}`,
    gifts: campaign.tagline,
    /** Frase de portada con el plazo: «Joyas para regalar…, hasta el jueves 24 de diciembre». */
    pitch: `${campaign.pitch}, hasta el ${campaign.endsLabel}`,
    automatic: "El descuento se aplica solo en tu bolsa, sin códigos",
    /** Bases de la promoción (duración y condiciones, Ley del Consumidor). */
    terms: `Promoción válida ${campaign.periodLabel}, hasta las 23:59 h del último día o hasta agotar stock. Descuentos de ${campaign.minPercent}% a ${campaign.maxPercent}% según la joya, ya aplicados en el precio que ves.${
      campaign.combinableWithCodes ? "" : " No acumulable con códigos de descuento."
    }`,
  };
}
