import { campaigns, type CampaignTheme, type ProductPromo } from "@/lib/campaign";

/** Estética de la campaña que rebajó una joya (por su id); si no se encuentra, la de Black Friday. */
export function activeThemeOf(promo: Pick<ProductPromo, "campaign">): CampaignTheme {
  return campaigns.find((campaign) => campaign.id === promo.campaign)?.theme ?? "black-friday";
}
