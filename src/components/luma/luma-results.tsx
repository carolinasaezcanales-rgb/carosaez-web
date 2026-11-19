"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { Sparkle, StarDivider } from "@/components/brand/sparkle";
import { Button, ButtonLink } from "@/components/ui/button";
import { useCatalog } from "@/components/catalog-provider";
import { whatsappLink } from "@/lib/site";
import { RecommendationCard, type LumaRecommendation } from "./recommendation-card";

export type LumaResult = { perfil: string; recomendaciones: LumaRecommendation[]; consejo: string };

export function LumaResults({ result, onReset }: { result: LumaResult; onReset: () => void }) {
  const { bySlug } = useCatalog();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const picks = result.recomendaciones.flatMap((rec) => {
    const product = bySlug.get(rec.slug);
    return product ? [{ rec, product }] : [];
  });

  return (
    <div>
      <div className="mx-auto max-w-2xl text-center">
        <p className="eyebrow flex items-center justify-center gap-3 text-taupe">
          <Sparkle className="size-2.5 text-gold-deep" />
          Tu selección de Luma
        </p>
        <h2 ref={headingRef} tabIndex={-1} className="mt-5 scroll-mt-28 font-serif text-display-md text-ink focus:outline-none">
          Esto es lo que <em className="text-bronze">elegí</em> para ti
        </h2>
        <StarDivider className="mx-auto mt-6 w-28" />
        <p className="mt-7 text-[1rem] leading-relaxed text-ink/85">{result.perfil}</p>
      </div>

      <ul className="mt-12 grid gap-6 md:mt-16 lg:grid-cols-3 xl:gap-8 [&>li]:min-w-0 lg:[&:has(>li:nth-child(4))]:grid-cols-4">
        {picks.map(({ rec, product }, index) => (
          <li key={rec.slug}>
            <RecommendationCard product={product} rec={rec} index={index} />
          </li>
        ))}
      </ul>

      <div className="mx-auto mt-14 max-w-2xl rounded-[3px] bg-sand px-6 py-8 text-center md:px-10">
        <p className="eyebrow text-[0.625rem] text-bronze">Un consejo de Luma</p>
        <p className="mt-3 font-serif text-[1.1875rem] leading-relaxed text-ink">{result.consejo}</p>
      </div>

      <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Button variant="outline" size="lg" onClick={onReset}>
          <RotateCcw strokeWidth={1.3} />
          Probar con otra persona
        </Button>
        <ButtonLink href={whatsappLink("Hola, usé Luma y me gustaría una asesoría con una joya.")} variant="ghost" size="lg" target="_blank" rel="noopener noreferrer">
          Hablar con nosotras
        </ButtonLink>
      </div>
    </div>
  );
}
