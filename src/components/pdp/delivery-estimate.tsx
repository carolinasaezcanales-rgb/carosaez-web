"use client";

import { Truck } from "lucide-react";
import { useSyncExternalStore } from "react";
import { deliveryWindow } from "@/lib/delivery";
import { cn } from "@/lib/utils";

const subscribeNothing = () => () => {};
/** Texto plano (estable entre renders) para `useSyncExternalStore`; se separa al pintar. */
const snapshot = () => {
  const { from, to } = deliveryWindow(new Date());
  return `${from}|${to}`;
};

/** «Llega aprox. entre el jue 12 y el mar 17 de nov»: solo en el navegador, con el alto reservado para no saltar. */
export function DeliveryEstimate({ className }: { className?: string }) {
  const range = useSyncExternalStore(subscribeNothing, snapshot, () => null);
  const [from, to] = range?.split("|") ?? [];

  return (
    <p className={cn("flex min-h-5 items-center gap-2.5 text-[0.8125rem] leading-snug text-taupe", className)}>
      <Truck aria-hidden className="size-4 shrink-0 text-bronze" strokeWidth={1.2} />
      {range && (
        <span>
          Llega aprox. entre el <strong className="font-medium text-ink">{from}</strong> y el{" "}
          <strong className="font-medium text-ink">{to}</strong>
        </span>
      )}
    </p>
  );
}
