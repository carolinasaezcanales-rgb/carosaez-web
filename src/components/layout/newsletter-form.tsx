"use client";

import { ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useActionState, useId } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { subscribeToNewsletter, type NewsletterState } from "@/lib/actions/newsletter";
import { cn } from "@/lib/utils";

const initialState: NewsletterState = { status: "idle" };

/** Formulario de suscripción con Server Action y estado optimista de envío. */
export function NewsletterForm({ className }: { className?: string }) {
  const [state, formAction, pending] = useActionState(subscribeToNewsletter, initialState);
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className={cn("w-full", className)}>
      <AnimatePresence mode="wait" initial={false}>
        {state.status === "success" ? (
          <motion.p
            key="success"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-3 border-b border-gold/60 py-3.5 text-[0.875rem] text-ink"
            role="status"
          >
            <Sparkle className="mt-1.5 size-2.5 text-gold" />
            {state.message}
          </motion.p>
        ) : (
          <motion.form
            key="form"
            action={formAction}
            exit={{ opacity: 0, y: -8 }}
            className="group flex items-center gap-4 border-b border-ink/25 transition-colors focus-within:border-ink"
          >
            <input
              type="text"
              name="company"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              className="pointer-events-none absolute -left-[9999px] size-px opacity-0"
            />
            <label htmlFor={id} className="sr-only">
              Correo electrónico
            </label>
            <input
              id={id}
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Tu correo electrónico"
              aria-invalid={state.status === "error"}
              aria-describedby={state.status === "error" ? errorId : undefined}
              className="h-12 min-w-0 flex-1 bg-transparent text-[0.875rem] text-ink placeholder:text-taupe/70 focus:outline-none"
            />
            <button
              type="submit"
              disabled={pending}
              className="eyebrow inline-flex items-center gap-2 text-[0.625rem] text-ink transition-colors hover:text-bronze disabled:opacity-50"
            >
              {pending ? "Enviando…" : "Suscribirme"}
              <ArrowRight className="size-3.5 transition-transform duration-500 ease-luxe group-focus-within:translate-x-0.5" strokeWidth={1.25} />
            </button>
          </motion.form>
        )}
      </AnimatePresence>
      {state.status === "error" && (
        <p id={errorId} role="alert" className="mt-2 text-[0.75rem] text-[#a2533f]">
          {state.message}
        </p>
      )}
    </div>
  );
}
