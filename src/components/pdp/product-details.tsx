import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { careTips } from "@/components/pdp/content";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { Material, Product } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { commerce } from "@/lib/site";

/** Acordeón de la ficha: detalles, cuidados y envíos y cambios. */
export function ProductDetails({ product, material }: { product: Product; material?: Material }) {
  return (
    <Accordion type="single" collapsible>
      <AccordionItem value="detalles">
        <AccordionTrigger>Detalles</AccordionTrigger>
        <AccordionContent>
          <dl className="grid grid-cols-[minmax(6.5rem,auto)_1fr] gap-x-6 gap-y-3">
            {product.details.map((detail) => (
              <Fragment key={detail.label}>
                <dt className="eyebrow pt-[0.2rem] text-[0.5625rem] text-taupe">{detail.label}</dt>
                <dd className="text-ink/85">{detail.value}</dd>
              </Fragment>
            ))}
            <dt className="eyebrow pt-[0.2rem] text-[0.5625rem] text-taupe">Código</dt>
            <dd className="text-ink/85 uppercase tabular-nums">{product.id}</dd>
          </dl>
          {material && (
            <p className="mt-5 border-t border-line pt-5">
              <span className="text-ink">{material.name}.</span> {material.description}
            </p>
          )}
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="cuidados">
        <AccordionTrigger>Cuidados</AccordionTrigger>
        <AccordionContent>
          <ul className="space-y-2.5">
            {careTips[product.material].map((tip) => (
              <li key={tip} className="flex gap-3">
                <Sparkle className="mt-[0.45rem] size-2 text-gold" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/cuidados"
            className="eyebrow mt-5 inline-flex items-center gap-1.5 text-[0.5625rem] text-ink link-underline"
          >
            Guía de cuidados <ArrowUpRight className="size-3" strokeWidth={1.25} />
          </Link>
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="envios">
        <AccordionTrigger>Envíos y cambios</AccordionTrigger>
        <AccordionContent>
          <ul className="divide-y divide-line/80">
            {commerce.shippingMethods.map((method) => (
              <li key={method.id} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
                <span>
                  <span className="text-ink">{method.name}</span>
                  <span className="block text-[0.8125rem]">{method.description}</span>
                </span>
                <span className="shrink-0 text-ink tabular-nums">
                  {method.id === "express" ? "Según destino" : (method.price as number) === 0 ? "Sin costo" : formatPrice(method.price)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4">
            Envío estándar <span className="text-ink">gratis</span> en compras sobre{" "}
            {formatPrice(commerce.freeShippingThreshold)}.{" "}
            {product.category === "aros"
              ? "Por higiene, los aros solo se cambian si presentan un defecto de fabricación."
              : `Tienes ${commerce.returnDays} días para cambiar tu joya: solo debe estar sin uso y en su caja original.`}
          </p>
          <Link
            href="/envios-y-cambios"
            className="eyebrow mt-5 inline-flex items-center gap-1.5 text-[0.5625rem] text-ink link-underline"
          >
            Envíos y cambios <ArrowUpRight className="size-3" strokeWidth={1.25} />
          </Link>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
