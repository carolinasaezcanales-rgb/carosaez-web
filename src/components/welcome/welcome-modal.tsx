"use client";

import { Check, Copy, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { OtpLogin } from "@/components/account/otp-login";
import { Sparkle } from "@/components/brand/sparkle";
import { useCatalog } from "@/components/catalog-provider";
import { ButtonLink } from "@/components/ui/button";
import { photos } from "@/lib/images";
import { claimWelcomeAction, type WelcomeResult } from "@/server/auth/welcome-actions";
import { useCheckout } from "@/stores/checkout";
import { useCustomer } from "@/stores/customer";

const ease = [0.22, 1, 0.36, 1] as const;
/**
 * Aparece una sola vez por navegador, cuando la persona ya vio joyas: desde los 8 s si bajó una pantalla o abrió otra
 * página; si no, a los 30 s. Así no tapa el catálogo a quien recién llega (por ejemplo, desde un anuncio).
 */
const STORAGE_KEY = "cs-welcome-v1";
const DELAY_MS = 8000;
const FALLBACK_MS = 30000;
const RETRY_MS = 4000;
const MAX_RETRIES = 30;
/** Páginas donde no interrumpe (ya hay un flujo de cuenta, de compra o de asesoría en curso). */
const SKIP = ["/cuenta", "/carrito", "/luma", "/seguimiento", "/baja"];

const readSeen = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
};
const markSeen = (value: string) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* sin almacenamiento: puede volver a aparecer, pero nunca rompe la página */
  }
};

/** Modal de bienvenida: correo → código (OTP) → cuenta, suscripción y 10 % en la primera compra. */
export function WelcomeModal() {
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const engagedRef = useRef(false);
  useEffect(() => {
    if (pathRef.current !== pathname) engagedRef.current = true;
    pathRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY < window.innerHeight * 0.6) return;
      engagedRef.current = true;
      window.removeEventListener("scroll", onScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<"form" | "done">("form");
  const [result, setResult] = useState<WelcomeResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Con una campaña que no se combina con códigos (Black Friday), ofrecer «10 % en tu primera compra» sería
  // prometer una rebaja que no se va a sumar: el modal espera a que termine.
  const { campaign } = useCatalog();
  const paused = Boolean(campaign && !campaign.combinableWithCodes);

  // Programa la aparición: tras mirar joyas (o a los 30 s) y solo si hace falta (sin sesión, sin verla antes, sin otro diálogo abierto).
  useEffect(() => {
    if (paused || readSeen()) return;
    const start = Date.now();
    let attempts = 0;
    let timer = 0;
    const attempt = () => {
      if (readSeen()) return;
      const status = useCustomer.getState().status;
      if (status === "auth") return; // ya tiene sesión: no hace falta
      // El aviso de cookies (también role="dialog") no cuenta: casi nadie lo responde y el modal se rendía sin mostrarse.
      const busy =
        (!engagedRef.current && Date.now() - start < FALLBACK_MS) ||
        status === "unknown" ||
        SKIP.some((p) => pathRef.current.startsWith(p)) ||
        document.querySelector('[role="dialog"]:not([data-consent-banner])');
      if (busy) {
        if (++attempts <= MAX_RETRIES) timer = window.setTimeout(attempt, RETRY_MS);
        return;
      }
      markSeen(new Date().toISOString());
      setOpen(true);
    };
    timer = window.setTimeout(attempt, DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [paused]);

  const onSuccess = useCallback(async () => {
    markSeen("done");
    setProblem(null);
    const res = await claimWelcomeAction().catch(() => null);
    if (!res || !res.ok) {
      setProblem(res?.message ?? "Ingresaste, pero no pudimos terminar tu suscripción. Entra de nuevo desde Mi cuenta.");
      setPhase("done");
      return;
    }
    setResult(res.data ?? null);
    // Deja el 10 % ya aplicado en el checkout.
    if (res.data?.code) {
      useCheckout.getState().updateDraft({
        discountCode: res.data.code,
        discountInfo: { code: res.data.code, kind: "percent", value: res.data.percent ?? 10, label: "10% de bienvenida" },
      });
    }
    setPhase("done");
  }, []);

  const copy = async () => {
    if (!result?.code) return;
    try {
      await navigator.clipboard.writeText(result.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      /* el código también está en el correo */
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[60] bg-ink/45 backdrop-blur-[3px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount onOpenAutoFocus={(event) => event.preventDefault()}>
              <motion.div
                data-lenis-prevent
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.7, ease }}
                className="fixed top-1/2 left-1/2 z-[61] max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-[54rem] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-[3px] border border-line bg-ivory shadow-[0_30px_80px_-24px_rgba(59,50,42,0.45)] md:grid md:grid-cols-[0.9fr_1.1fr] md:overflow-hidden"
              >
                <Dialog.Close
                  aria-label="Cerrar"
                  className="absolute top-2.5 right-2.5 z-10 grid size-10 place-items-center rounded-full bg-ivory/80 text-ink backdrop-blur-sm transition-colors hover:bg-ivory md:top-3 md:right-3 md:bg-transparent md:text-taupe md:backdrop-blur-none md:hover:bg-transparent md:hover:text-ink"
                >
                  <X className="size-5" strokeWidth={1.2} />
                </Dialog.Close>

                {/* Modelo */}
                <div className="relative h-44 shrink-0 overflow-hidden sm:h-56 md:h-auto md:min-h-[34rem]">
                  <Image
                    src={photos.heroPortrait}
                    alt="Modelo con el collar Corazón de Miel de Caro Sáez"
                    fill
                    sizes="(min-width: 768px) 430px, 100vw"
                    className="object-cover object-[50%_26%] md:object-[50%_30%]"
                  />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink/40 via-transparent to-transparent md:from-ink/30" />
                  <div className="absolute bottom-4 left-4 flex size-[4.75rem] flex-col items-center justify-center rounded-full border border-ivory/70 bg-ivory/90 text-center shadow-lg backdrop-blur-sm md:bottom-7 md:left-7 md:size-24">
                    <span className="font-serif text-[1.65rem] leading-none text-bronze md:text-[2rem]">10%</span>
                    <span className="eyebrow mt-1 text-[0.5rem] leading-tight text-taupe">primera<br />compra</span>
                  </div>
                </div>

                {/* Contenido */}
                <div className="px-6 pt-6 pb-7 md:flex md:flex-col md:justify-center md:px-11 md:py-12">
                  <AnimatePresence mode="wait" initial={false}>
                    {phase === "form" ? (
                      <motion.div
                        key="form"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.4, ease }}
                      >
                        <p className="eyebrow flex items-center gap-2.5 text-[0.625rem] text-gold-deep">
                          <Sparkle className="size-2.5 text-gold" />
                          Bienvenida a la comunidad
                        </p>
                        <Dialog.Title className="mt-3 font-serif text-[1.75rem] leading-[1.12] text-ink sm:text-[2rem] md:text-[2.25rem]">
                          Un regalo para tu <em className="text-bronze">primera joya</em>
                        </Dialog.Title>
                        <Dialog.Description className="mt-3 mb-6 text-[0.875rem] leading-relaxed text-taupe">
                          Suscríbete y recibe <strong className="font-medium text-ink">10 % de descuento</strong> en tu primera compra, más lanzamientos y
                          novedades antes que nadie. Tu cuenta queda creada y abierta por 30 días.
                        </Dialog.Description>
                        <OtpLogin sendLabel="Quiero mi 10 %" autoFocus={false} onSuccess={onSuccess} />
                        <p className="mt-5 text-center text-[0.6875rem] leading-relaxed text-taupe/90 md:text-left">
                          Al continuar aceptas recibir correos de Caro Sáez con novedades y ofertas; puedes darte de baja cuando quieras. Revisa nuestros{" "}
                          <Link href="/terminos" className="underline underline-offset-2 hover:text-ink">términos</Link> y{" "}
                          <Link href="/privacidad" className="underline underline-offset-2 hover:text-ink">privacidad</Link>.
                        </p>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="done"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.5, ease }}
                        className="text-center md:text-left"
                      >
                        <p className="eyebrow flex items-center justify-center gap-2.5 text-[0.625rem] text-gold-deep md:justify-start">
                          <Sparkle className="size-2.5 animate-twinkle text-gold" />
                          {problem ? "Casi listo" : "Ya eres parte"}
                        </p>
                        <Dialog.Title className="mt-3 font-serif text-[1.75rem] leading-[1.12] text-ink sm:text-[2rem] md:text-[2.25rem]">
                          {problem ? "Entraste a tu cuenta" : result?.eligible === false ? <>Qué bueno <em className="text-bronze">verte de nuevo</em></> : <>¡Bienvenida, <em className="text-bronze">qué alegría!</em></>}
                        </Dialog.Title>
                        <Dialog.Description className="mt-3 mb-6 text-[0.875rem] leading-relaxed text-taupe">
                          {problem
                            ? problem
                            : result?.eligible === false
                              ? "Tu cuenta está abierta por 30 días y quedaste suscrita a nuestras novedades. El 10 % es solo para la primera compra, pero siempre tendrás envíos y cambios simples."
                              : "Tu cuenta quedó abierta por 30 días y ya estás suscrita. Aquí está tu código; también te lo enviamos a tu correo."}
                        </Dialog.Description>

                        {result?.code && (
                          <div className="relative mx-auto flex max-w-sm flex-col items-center gap-2 border border-dashed border-gold/70 bg-sand/60 px-5 py-5 md:mx-0">
                            <span className="eyebrow text-[0.5625rem] text-taupe">Tu código · {result.percent ?? 10}% en tu primera compra</span>
                            <span className="font-serif text-[1.75rem] tracking-[0.18em] text-ink">{result.code}</span>
                            <button
                              type="button"
                              onClick={copy}
                              className="eyebrow inline-flex items-center gap-2 text-[0.625rem] text-bronze transition-colors hover:text-ink"
                            >
                              {copied ? <Check className="size-3.5" strokeWidth={1.4} /> : <Copy className="size-3.5" strokeWidth={1.3} />}
                              {copied ? "Copiado" : "Copiar código"}
                            </button>
                            <p className="mt-1 text-[0.6875rem] text-taupe">Ya lo dejamos aplicado en tu bolsa.</p>
                          </div>
                        )}

                        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                          <ButtonLink href="/joyas" variant="primary" size="lg" className="w-full sm:w-auto" onClick={() => setOpen(false)}>
                            Descubrir las joyas
                          </ButtonLink>
                          <Dialog.Close className="eyebrow py-3 text-[0.625rem] whitespace-nowrap text-taupe transition-colors hover:text-ink">Seguir mirando</Dialog.Close>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
