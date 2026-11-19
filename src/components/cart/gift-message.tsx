"use client";

import { Gift, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";
import { GIFT_MESSAGE_MAX } from "@/components/cart/gift";
import { Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { useCart } from "@/stores/cart";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Tarjeta de regalo escrita a mano. El mensaje vive en el carrito (`giftMessage`)
 * para que el checkout lo reciba prellenado.
 */
export function GiftMessage({ className, tone = "plain" }: { className?: string; tone?: "plain" | "card" }) {
  const id = useId();
  const message = useCart((state) => state.giftMessage);
  const setMessage = useCart((state) => state.setGiftMessage);
  const [open, setOpen] = useState(message.length > 0);
  const panelId = `${id}-panel`;
  const fieldId = `${id}-message`;
  const counterId = `${id}-counter`;

  const close = () => {
    setMessage("");
    setOpen(false);
  };

  return (
    <div className={cn(tone === "card" && "rounded-[3px] border border-line bg-ivory/70 px-5 py-4", className)}>
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => (open ? close() : setOpen(true))}
          className="group inline-flex items-center gap-3 text-left text-[0.8125rem] text-ink transition-colors hover:text-bronze"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full border border-beige text-bronze transition-colors group-hover:border-bronze/50">
            <Gift className="size-3.5" strokeWidth={1.25} />
          </span>
          <span>
            <span className="block font-medium">
              {open ? "Tarjeta de regalo" : "Agregar tarjeta de regalo"}
            </span>
            <span className="block text-[0.6875rem] text-taupe">La escribimos a mano y va dentro de tu caja</span>
          </span>
        </button>
        {open && (
          <button
            type="button"
            onClick={close}
            aria-label="Quitar tarjeta de regalo"
            className="grid size-8 shrink-0 place-items-center rounded-full text-taupe transition-colors hover:text-ink"
          >
            <X className="size-3.5" strokeWidth={1.25} />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.5, ease }}
            className="overflow-hidden"
          >
            <div className="pt-4">
              <label htmlFor={fieldId} className="sr-only">
                Mensaje para la tarjeta de regalo
              </label>
              <Textarea
                id={fieldId}
                value={message}
                maxLength={GIFT_MESSAGE_MAX}
                onChange={(event) => setMessage(event.target.value.slice(0, GIFT_MESSAGE_MAX))}
                placeholder="Escribe unas palabras para quien recibe tu regalo…"
                aria-describedby={counterId}
                rows={3}
                className="min-h-24 resize-none bg-ivory font-serif text-[0.95rem] leading-relaxed italic placeholder:font-sans placeholder:text-[0.8125rem] placeholder:not-italic"
              />
              <p id={counterId} className="mt-1.5 text-right text-[0.6875rem] text-taupe tabular-nums">
                {message.length}/{GIFT_MESSAGE_MAX}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
