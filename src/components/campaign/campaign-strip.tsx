import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { campaignCopy } from "@/components/campaign/copy";
import { Container } from "@/components/ui/container";
import type { PublicCampaign } from "@/lib/campaign";

/** Franja de la campaña sobre los listados de joyas: el anuncio, hasta cuándo y las condiciones. */
export function CampaignStrip({ campaign }: { campaign: PublicCampaign }) {
  const copy = campaignCopy(campaign);
  return (
    <aside aria-label={`${campaign.name}: ${copy.claim}`} className="border-b border-line bg-sand/60">
      <Container className="flex flex-col gap-x-8 gap-y-2 py-4 md:flex-row md:items-center md:justify-between md:py-5">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="eyebrow inline-flex items-center gap-2 text-[0.625rem] text-bronze">
            <Sparkle className="size-2 text-gold" />
            {campaign.name}
          </span>
          <span className="font-serif text-[1.125rem] leading-snug text-ink">
            {copy.claim}. <em className="text-bronze">{copy.gifts}.</em>
          </span>
        </p>
        <p className="text-[0.6875rem] leading-relaxed text-taupe md:max-w-sm md:text-right">
          {copy.until}. {copy.automatic}.{" "}
          <Link href="/terminos#promociones" className="underline underline-offset-2 hover:text-ink">
            Condiciones
          </Link>
        </p>
      </Container>
    </aside>
  );
}
