import { Check, ExternalLink } from "lucide-react";
import { formatDateTime } from "@/components/account/order-meta";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PublicShipment, PublicStage } from "@/server/shipping/public-status";

const steps: { stage: PublicStage; label: string }[] = [
  { stage: "preparing", label: "Preparando tu pedido" },
  { stage: "transit", label: "En camino" },
  { stage: "delivered", label: "Entregado" },
];

const rank: Record<PublicStage, number> = { preparing: 0, pickup: 0, transit: 1, delivered: 2 };

/** Línea de tiempo amable del envío para la clienta: tres pasos, N° de seguimiento y botón «Seguir mi envío». */
export function ShipmentTimeline({ shipment, className }: { shipment: PublicShipment; className?: string }) {
  const current = rank[shipment.stage];
  return (
    <div className={className}>
      <p className="font-serif text-[1.1rem] leading-snug text-ink">{shipment.headline}</p>
      <p className="mt-1 text-[0.8125rem] leading-relaxed text-taupe">{shipment.text}</p>

      <ol aria-label="Estado del envío" className="mt-5 space-y-0">
        {steps.map((step, index) => {
          const done = index < current || (index === current && shipment.stage === "delivered");
          const active = index === current && !done;
          return (
            <li key={step.stage} className="relative flex gap-3 pb-5 last:pb-0" aria-current={active ? "step" : undefined}>
              {index < steps.length - 1 && <span aria-hidden className={cn("absolute top-6 bottom-0 left-[0.6875rem] w-px", index < current ? "bg-gold" : "bg-line")} />}
              <span
                className={cn(
                  "relative z-10 grid size-[1.4375rem] shrink-0 place-items-center rounded-full border text-[0.625rem]",
                  done && "border-gold bg-gold text-ivory",
                  active && "border-gold bg-cream text-bronze",
                  !done && !active && "border-beige bg-cream text-taupe",
                )}
              >
                {done ? <Check className="size-3" strokeWidth={1.8} /> : active ? <span className="size-1.5 rounded-full bg-gold" /> : index + 1}
              </span>
              <span className={cn("pt-0.5 text-[0.8125rem]", done || active ? "text-ink" : "text-taupe")}>
                {step.label}
                {done && <span className="sr-only"> (completado)</span>}
                {active && <span className="sr-only"> (en curso)</span>}
              </span>
            </li>
          );
        })}
      </ol>

      {shipment.trackingNumber && (
        <div className="mt-5 border-t border-line pt-4">
          <span className="eyebrow block text-[0.5625rem] text-taupe">Seguimiento · {shipment.carrierName}</span>
          <span className="mt-1 block text-[0.9rem] text-ink tabular-nums">{shipment.trackingNumber}</span>
          {shipment.trackingUrl && (
            <ButtonLink href={shipment.trackingUrl} target="_blank" rel="noreferrer" variant="outline" size="sm" className="mt-3">
              Seguir mi envío <ExternalLink />
            </ButtonLink>
          )}
        </div>
      )}

      {shipment.events.length > 0 && (
        <ol className="mt-5 space-y-3 border-l border-line pl-4">
          {shipment.events.map((event, i) => (
            <li key={`${event.at}-${i}`} className="relative text-[0.75rem] leading-relaxed text-taupe">
              <span aria-hidden className="absolute top-1.5 -left-[1.28rem] size-1.5 rounded-full bg-gold" />
              {event.at && formatDateTime(event.at) && <span className="block text-[0.6875rem] text-taupe/80">{formatDateTime(event.at)}</span>}
              <span className="text-ink">{event.text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
