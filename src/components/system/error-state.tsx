"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useTransition } from "react";
import { Sparkle, StarDivider } from "@/components/brand/sparkle";
import { WhatsAppIcon } from "@/components/icons/social";
import { Button, ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { whatsappLink } from "@/lib/site";

const ease = [0.22, 1, 0.36, 1] as const;

/** Identificador del error de servidor (si existe) para cruzarlo con los registros. */
export function errorDigest(error: unknown) {
  if (typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string") {
    return error.digest;
  }
  return undefined;
}

/** Cadena de eslabones con uno abierto: la metáfora del "enredo". */
function OpenChain({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 48" fill="none" className={className} aria-hidden>
      <rect x="4" y="12" width="38" height="24" rx="12" stroke="currentColor" strokeWidth="1.4" />
      <rect x="31" y="15" width="34" height="18" rx="9" stroke="currentColor" strokeWidth="1.4" opacity="0.8" />
      <path
        d="M76 14.5c-5.2 1-9 5.2-9 9.5s3.8 8.5 9 9.5M90 14c5.6.8 10 5 10 10s-4.4 9.2-10 10"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path d="M108 24c.4 3.5 3.1 6.2 6.6 6.6-3.5.4-6.2 3.1-6.6 6.6-.4-3.5-3.1-6.2-6.6-6.6 3.5-.4 6.2-3.1 6.6-6.6Z" fill="var(--color-gold)" transform="translate(0 -18)" />
    </svg>
  );
}

type ErrorStateProps = {
  error: unknown;
  retry: () => void;
};

/** Estado de error elegante para los límites de error de la tienda. */
export function ErrorState({ error, retry }: ErrorStateProps) {
  const [pending, startTransition] = useTransition();
  const digest = errorDigest(error);

  return (
    <section className="relative overflow-hidden py-24 md:py-36">
      <div
        aria-hidden
        className="pointer-events-none absolute top-0 left-1/2 aspect-square w-[min(48rem,130vw)] -translate-x-1/2 -translate-y-1/3 rounded-full bg-[radial-gradient(closest-side,var(--color-blush),transparent)]"
      />
      <Container className="relative flex flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1, ease }}
          className="flex flex-col items-center"
        >
          <OpenChain className="w-36 text-bronze md:w-44" />
          <p className="eyebrow mt-10 flex items-center gap-2.5 text-taupe">
            <Sparkle className="size-2 text-gold" />
            Algo no salió bien
            <Sparkle className="size-2 text-gold" />
          </p>
          <h1 className="mt-6 max-w-3xl font-serif text-display-lg text-ink">
            Se nos <em className="text-bronze">enredó</em> la cadena
          </h1>
          <p className="mt-6 max-w-lg text-[0.98rem] leading-relaxed text-taupe">
            Tuvimos un problema al cargar esta página. Inténtalo de nuevo en un momento; si sigue pasando, escríbenos y
            te ayudamos enseguida.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.2, ease }}
          className="mt-10 flex w-full flex-col items-center gap-8"
        >
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button onClick={() => startTransition(() => retry())} disabled={pending} aria-busy={pending}>
              <RotateCcw className={pending ? "animate-spin" : undefined} strokeWidth={1.3} />
              {pending ? "Reintentando…" : "Intentar de nuevo"}
            </Button>
            <ButtonLink href="/" variant="outline">
              Volver al inicio
            </ButtonLink>
          </div>

          <StarDivider className="w-28" />

          <div className="flex flex-col items-center gap-3 text-[0.8125rem] text-taupe">
            <a
              href={whatsappLink(
                digest
                  ? `Hola Caro Sáez, tuve un problema en la tienda (código ${digest}).`
                  : "Hola Caro Sáez, tuve un problema en la tienda.",
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-ink transition-colors hover:text-bronze"
            >
              <WhatsAppIcon className="size-4" />
              <span className="link-underline">Escríbenos por WhatsApp</span>
            </a>
            <Link href="/joyas" className="inline-flex items-center gap-2 text-ink transition-colors hover:text-bronze">
              <span className="link-underline">Seguir mirando joyas</span>
              <ArrowRight className="size-3.5" strokeWidth={1.25} />
            </Link>
            {digest && <p className="mt-2 text-[0.6875rem] tracking-wide text-taupe/70">Código de referencia: {digest}</p>}
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
