"use client";

import { COLLECT_LABEL, isCollectShipment } from "@/lib/shipping-collect";
import { Gift, Lock, RotateCcw, Tag, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useId, useState, type FormEvent } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { findDiscount, type OrderQuote } from "@/components/checkout/pricing";
import { lookupDiscount } from "@/lib/actions/discount";
import { Button } from "@/components/ui/button";
import { FieldError, Input } from "@/components/ui/field";
import { formatPrice, installment } from "@/lib/format";
import { commerce } from "@/lib/site";
import { cn } from "@/lib/utils";
import { useCheckout } from "@/stores/checkout";

const ease = [0.22, 1, 0.36, 1] as const;

/** Monto que se "desliza" al cambiar (descuento, envío). */
export function RollingPrice({ value, className, prefix = "" }: { value: number; className?: string; prefix?: string }) {
  return (
    <span className={cn("relative inline-flex overflow-hidden tabular-nums", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: "70%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-70%", opacity: 0 }}
          transition={{ duration: 0.5, ease }}
        >
          {prefix}
          {formatPrice(value)}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function DiscountCode({ serverError, quote }: { serverError?: string; quote: OrderQuote }) {
  const id = useId();
  const applied = useCheckout((state) => state.draft.discountCode);
  const info = useCheckout((state) => state.draft.discountInfo);
  const updateDraft = useCheckout((state) => state.updateDraft);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const discount = findDiscount(applied, info);
  const message = error ?? (applied ? serverError : undefined);

  const apply = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim()) {
      setError("Ingresa un código.");
      return;
    }
    const known = findDiscount(code);
    if (known) {
      updateDraft({ discountCode: known.code, discountInfo: null });
      setCode("");
      setError(null);
      return;
    }
    // Códigos creados en el admin: los valida el servidor (vigencia, mínimo de compra, usos).
    setChecking(true);
    const result = await lookupDiscount(code, quote.codeSubtotal).catch(() => null);
    setChecking(false);
    if (!result) {
      setError("No pudimos validar el código. Inténtalo de nuevo.");
      return;
    }
    if (!result.ok) {
      setError(result.message);
      return;
    }
    updateDraft({ discountCode: result.code, discountInfo: { code: result.code, kind: result.kind, value: result.value, label: result.label } });
    setCode("");
    setError(null);
  };

  return (
    <div>
      <AnimatePresence mode="wait" initial={false}>
        {discount ? (
          <motion.div
            key="applied"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.4, ease }}
            className="flex items-center justify-between gap-3 rounded-[3px] border border-gold/50 bg-ivory/70 py-2.5 pr-2 pl-4"
          >
            <span className="flex items-center gap-2.5 text-[0.8125rem] text-ink">
              <Tag className="size-3.5 text-bronze" strokeWidth={1.3} />
              <span className="font-medium tracking-[0.08em]">{discount.code}</span>
              <span className="text-taupe">· {discount.label}</span>
            </span>
            <button
              type="button"
              onClick={() => updateDraft({ discountCode: "", discountInfo: null })}
              aria-label={`Quitar el código ${discount.code}`}
              className="grid size-8 place-items-center text-taupe transition-colors hover:text-ink"
            >
              <X className="size-3.5" strokeWidth={1.3} />
            </button>
          </motion.div>
        ) : (
          // No es un <form> anidado: el resumen vive fuera del formulario del checkout.
          <motion.form
            key="field"
            onSubmit={apply}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.4, ease }}
            className="flex gap-2"
          >
            <label htmlFor={`${id}-code`} className="sr-only">
              Código de descuento
            </label>
            <Input
              id={`${id}-code`}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError(null);
              }}
              placeholder="Código de descuento"
              autoComplete="off"
              autoCapitalize="characters"
              aria-invalid={Boolean(message)}
              aria-describedby={message ? `${id}-error` : undefined}
              className="h-11 uppercase placeholder:normal-case"
            />
            <Button type="submit" variant="outline" className="h-11 px-5" disabled={checking}>
              {checking ? "Validando…" : "Aplicar"}
            </Button>
          </motion.form>
        )}
      </AnimatePresence>
      <FieldError id={`${id}-error`}>{message}</FieldError>
    </div>
  );
}

/** Resumen del pedido: miniaturas, código de descuento y totales. */
export function OrderSummary({
  quote,
  discountError,
  className,
}: {
  quote: OrderQuote;
  discountError?: string;
  className?: string;
}) {
  const shipping = quote.shipping;
  const { bySlug } = useCatalog();
  return (
    <div className={className}>
      <ul aria-label="Joyas de tu pedido" className="space-y-5">
        {quote.lines.map((line) => {
          const product = bySlug.get(line.slug);
          return (
            <li key={line.id} className="flex items-center gap-4">
              <div className="relative w-16 shrink-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-[3px] bg-sand ring-1 ring-line">
                  {product && (
                    <Image
                      src={product.images[0]}
                      alt={line.name}
                      fill
                      sizes="64px"
                      placeholder="blur"
                      className="object-cover"
                    />
                  )}
                </div>
                <span className="absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-bronze px-1 text-[0.625rem] font-semibold text-cream tabular-nums">
                  <span className="sr-only">Cantidad: </span>
                  {line.quantity}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-serif text-[0.98rem] leading-snug text-ink">{line.name}</p>
                <p className="mt-0.5 text-[0.6875rem] text-taupe">
                  {[line.material, line.option && `${line.optionName} ${line.option}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <p className="shrink-0 text-right text-[0.8125rem] text-ink tabular-nums">
                {line.listPrice && (
                  <s className="block text-[0.6875rem] text-taupe/70">
                    <span className="sr-only">Antes </span>
                    {formatPrice(line.listPrice * line.quantity)}
                  </s>
                )}
                <span className={cn(line.listPrice && "text-bronze")}>{formatPrice(line.lineTotal)}</span>
              </p>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 border-t border-line pt-7">
        {quote.savings > 0 && quote.codeSubtotal <= 0 ? (
          // Toda la bolsa ya va rebajada por la campaña y los códigos no se suman: no se pide ninguno.
          <p className="flex items-start gap-2.5 rounded-[3px] border border-gold/50 bg-ivory/70 px-4 py-3 text-[0.8125rem] leading-relaxed text-ink">
            <Tag className="mt-0.5 size-3.5 shrink-0 text-bronze" strokeWidth={1.3} />
            <span>
              Tu descuento {quote.savingsLabel} ya está aplicado.{" "}
              <span className="text-taupe">Los códigos de descuento no se suman a esta campaña.</span>
            </span>
          </p>
        ) : (
          <DiscountCode serverError={discountError} quote={quote} />
        )}
      </div>

      <dl className="mt-7 space-y-3 text-[0.8125rem]">
        {quote.savings > 0 && (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-taupe">Precio normal</dt>
              <dd className="text-taupe tabular-nums line-through">{formatPrice(quote.subtotal + quote.savings)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-bronze">Descuento {quote.savingsLabel}</dt>
              <dd className="text-bronze">
                <RollingPrice value={quote.savings} prefix="−" />
              </dd>
            </div>
          </>
        )}
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-taupe">Subtotal</dt>
          <dd className="text-ink">
            <RollingPrice value={quote.subtotal} />
          </dd>
        </div>
        <AnimatePresence initial={false}>
          {quote.discount && (
            <motion.div
              key="discount"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.45, ease }}
              className="flex items-baseline justify-between gap-4 overflow-hidden"
            >
              <dt className="text-taupe">Descuento{quote.discount.percent ? ` (${quote.discount.percent}%)` : ""}</dt>
              <dd className="text-bronze">
                <RollingPrice value={quote.discount.amount} prefix="−" />
              </dd>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-taupe">
            Envío{shipping && !isCollectShipment(shipping) && <span className="text-taupe/75"> · {shipping.name}</span>}
          </dt>
          <dd className={cn(isCollectShipment(shipping) ? "text-right text-taupe" : shipping?.price === 0 ? "text-bronze" : "text-ink")}>
            {!shipping ? "—" : isCollectShipment(shipping) ? COLLECT_LABEL : shipping.price === 0 ? "Gratis" : <RollingPrice value={shipping.price} />}
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex items-baseline justify-between gap-4 border-t border-line pt-6">
        <span className="text-[0.9375rem] text-ink">Total</span>
        <span className="flex items-baseline gap-2.5">
          <span className="eyebrow text-[0.5rem] text-taupe">CLP</span>
          <RollingPrice value={quote.total} className="font-serif text-[2rem] leading-none text-ink" />
        </span>
      </div>
      {commerce.interestFreeInstallments && (
        <p className="mt-2 text-right text-[0.75rem] text-taupe">
          o {commerce.installments} cuotas sin interés de{" "}
          <span className="text-ink tabular-nums">{formatPrice(installment(quote.total, commerce.installments))}</span>
        </p>
      )}

      <ul className="mt-8 grid grid-cols-3 gap-3 border-t border-line pt-6 text-center text-[0.625rem] leading-snug text-taupe">
        {[
          { icon: Lock, text: "Pago seguro" },
          { icon: Gift, text: "Caja de regalo incluida" },
          { icon: RotateCcw, text: `Cambios en ${commerce.returnDays} días (aros, solo por falla)` },
        ].map(({ icon: Icon, text }) => (
          <li key={text} className="flex flex-col items-center gap-2">
            <Icon className="size-4 text-bronze" strokeWidth={1.2} />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
