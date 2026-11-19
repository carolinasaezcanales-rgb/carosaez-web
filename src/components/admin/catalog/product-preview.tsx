"use client";

import { Gift, Leaf, RotateCcw, Truck } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatPrice, installment, pluralize } from "@/lib/format";
import type { ProductFormState } from "./product-form";
import type { ProductChoiceLabels } from "./product-editor";

const badgeLabel: Record<string, string> = { nuevo: "Nuevo", "mas-vendido": "Más vendido", "edicion-limitada": "Edición limitada" };

/**
 * Vista previa fiel de la ficha de la tienda (misma jerarquía, tipografías y espaciado).
 * Usa contenedores (@container) para poder simular móvil y escritorio sin cambiar la ventana.
 */
export function ProductPreview({
  form,
  labels,
  freeShippingThreshold,
  installments,
  returnDays,
}: {
  form: ProductFormState;
  labels: ProductChoiceLabels;
  freeShippingThreshold: number;
  installments: number;
  returnDays: number;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [active, setActive] = useState(0);
  const [pickedOption, setPickedOption] = useState<string>();

  const price = Number(form.price) || 0;
  const compare = Number(form.compareAtPrice) || 0;
  const hasCompare = compare > price && price > 0;
  const images = form.images;
  const main = images[Math.min(active, Math.max(images.length - 1, 0))];
  const freeShipping = price >= freeShippingThreshold;
  const stockOf = (v: string) => Number(form.stock[v] ?? 0);
  const totalStock = form.hasOption
    ? form.optionValues.reduce((a, v) => a + (stockOf(v) || 0), 0)
    : Number(form.stock._ ?? 0) || 0;

  const assurances = [
    { icon: Truck, label: freeShipping ? "Envío gratis en esta joya" : `Envío gratis sobre ${formatPrice(freeShippingThreshold)}` },
    { icon: RotateCcw, label: `Cambios en ${returnDays} días` },
    { icon: Gift, label: "Caja de regalo incluida" },
    { icon: Leaf, label: "Hipoalergénica" },
  ];

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[0.75rem] text-taupe">Así se verá la ficha en la tienda (con lo que tienes escrito ahora).</p>
        <div role="group" aria-label="Dispositivo" className="flex rounded-[2px] border border-line p-0.5">
          {(["desktop", "mobile"] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={device === d}
              onClick={() => setDevice(d)}
              className={cn(
                "eyebrow rounded-[2px] px-3 py-1.5 text-[0.5625rem] transition-colors",
                device === d ? "bg-ink text-cream" : "text-taupe hover:text-ink",
              )}
            >
              {d === "desktop" ? "Escritorio" : "Móvil"}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-[3px] border border-line bg-cream p-3 sm:p-6">
        <div className={cn("@container mx-auto transition-[max-width] duration-500 ease-luxe", device === "mobile" ? "max-w-[390px]" : "max-w-[1100px]")}>
          <div className="grid gap-8 @3xl:grid-cols-[1.1fr_1fr] @3xl:gap-14">
            <div className="flex flex-col gap-3 @3xl:flex-row-reverse">
              <div className="relative aspect-[4/5] flex-1 overflow-hidden rounded-[2px] bg-sand">
                {main?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={main.url} alt={main.alt || form.name} className="size-full object-cover" />
                ) : (
                  <div className="grid size-full place-items-center px-6 text-center text-[0.8125rem] text-taupe">
                    Sube una imagen para ver la galería
                  </div>
                )}
              </div>
              {images.length > 1 && (
                <ul className="flex gap-2 @3xl:w-16 @3xl:flex-col">
                  {images.map((img, i) => (
                    <li key={img.key} className="w-16 @3xl:w-full">
                      <button
                        type="button"
                        onClick={() => setActive(i)}
                        aria-label={`Ver imagen ${i + 1}`}
                        aria-current={i === active}
                        className={cn("block aspect-square w-full overflow-hidden rounded-[2px] border bg-sand", i === active ? "border-ink" : "border-transparent opacity-70")}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt="" className="size-full object-cover" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.625rem] text-taupe">
                  <span className="text-bronze">Colección {labels.collections[form.collection] ?? "—"}</span>
                  <span aria-hidden className="text-line">|</span>
                  <span>{labels.materialsShort[form.material] ?? "—"}</span>
                </p>
                {form.badges.length > 0 && (
                  <ul className="flex gap-1.5">
                    {form.badges.map((b) => (
                      <li key={b} className="rounded-full border border-gold/45 px-2.5 py-1 text-[0.5625rem] font-medium tracking-[0.2em] text-bronze uppercase">
                        {badgeLabel[b]}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <h2 className="mt-5 font-serif text-[2.125rem] leading-[1.06] tracking-[-0.015em] text-ink @3xl:text-[2.5rem]">
                {form.name || "Nombre de la joya"}
              </h2>

              <p className="mt-4 flex items-center gap-2.5 text-[0.75rem] text-taupe">
                <span aria-label={`${form.rating} de 5`} className="text-gold">{"★".repeat(Math.round(Number(form.rating) || 0))}</span>
                <span aria-hidden className="text-line">·</span>
                {pluralize(Number(form.reviewCount) || 0, "reseña", "reseñas")}
              </p>

              <div className="mt-7">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-[1.5rem] leading-none tracking-[-0.01em] text-ink tabular-nums">{formatPrice(price)}</span>
                  {hasCompare && <span className="text-[1rem] text-taupe line-through tabular-nums">{formatPrice(compare)}</span>}
                  {hasCompare && <span className="eyebrow text-[0.5625rem] text-bronze">Ahorras {formatPrice(compare - price)}</span>}
                </div>
                <p className="mt-2.5 text-[0.8125rem] text-taupe">
                  o {installments} cuotas sin interés de <span className="text-ink tabular-nums">{formatPrice(installment(price, installments))}</span>
                </p>
              </div>

              <div className="mt-8 border-t border-line pt-8">
                <p className="font-serif text-[1.1875rem] leading-snug text-bronze italic">{form.tagline || "Una frase corta y cálida."}</p>
                <p className="mt-4 text-[0.9375rem] leading-relaxed whitespace-pre-line text-taupe">{form.description || "La descripción de la joya aparecerá aquí."}</p>
              </div>

              <div className="mt-9 space-y-5">
                {form.hasOption && form.optionValues.length > 0 && (
                  <div>
                    <p className="eyebrow mb-3 text-[0.625rem] text-taupe">{form.optionName || "Opción"}</p>
                    <div className="flex flex-wrap gap-2">
                      {form.optionValues.map((v) => {
                        const out = stockOf(v) <= 0;
                        return (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setPickedOption(v)}
                            aria-pressed={pickedOption === v}
                            className={cn(
                              "min-w-12 rounded-[2px] border px-3.5 py-2.5 text-[0.8125rem] transition-colors",
                              pickedOption === v ? "border-ink bg-ink text-cream" : "border-line text-ink hover:border-ink",
                              out && "text-taupe/50 line-through",
                            )}
                          >
                            {v}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <p className={cn("text-[0.75rem]", totalStock <= 0 ? "text-(--adm-bad)" : totalStock <= 5 ? "text-bronze" : "text-taupe")}>
                  {totalStock <= 0 ? "Agotado" : totalStock <= 5 ? `Quedan ${totalStock} unidades` : "Disponible"}
                </p>
                <div className="grid h-12 place-items-center rounded-[2px] bg-ink text-[0.6875rem] font-medium tracking-[0.24em] text-cream uppercase">
                  {totalStock <= 0 ? "Agotado" : "Agregar a la bolsa"}
                </div>
              </div>

              <div className="mt-9">
                <ul className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-6">
                  {assurances.map(({ icon: Icon, label }) => (
                    <li key={label} className="flex items-center gap-3 text-[0.75rem] leading-snug text-ink/80">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full border border-beige text-bronze">
                        <Icon aria-hidden className="size-[0.95rem]" strokeWidth={1.15} />
                      </span>
                      {label}
                    </li>
                  ))}
                </ul>
                {form.details.some((d) => d.label && d.value) && (
                  <dl className="mt-6 divide-y divide-line border-b border-line text-[0.8125rem]">
                    {form.details
                      .filter((d) => d.label && d.value)
                      .map((d, i) => (
                        <div key={i} className="grid grid-cols-[8rem_1fr] gap-4 py-3">
                          <dt className="text-taupe">{d.label}</dt>
                          <dd className="text-ink">{d.value}</dd>
                        </div>
                      ))}
                  </dl>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
