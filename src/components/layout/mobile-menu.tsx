"use client";

import { ArrowUpRight, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { MobileAccount } from "@/components/account/mobile-account";
import { Wordmark } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import { useCatalog } from "@/components/catalog-provider";
import { InstagramIcon, WhatsAppIcon } from "@/components/icons/social";
import { categories } from "@/lib/catalog";
import { useMainNav } from "@/components/layout/use-main-nav";
import { cn } from "@/lib/utils";
import { site, whatsappLink } from "@/lib/site";
import { useUI } from "@/stores/ui";

const ease = [0.22, 1, 0.36, 1] as const;

export function MobileMenu() {
  const open = useUI((state) => state.menuOpen);
  const { products } = useCatalog();
  const stocked = categories.filter((category) => products.some((product) => product.category === category.slug));
  const setOpen = useUI((state) => state.setMenuOpen);
  const close = () => setOpen(false);
  const nav = useMainNav();

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                data-lenis-prevent
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ duration: 0.65, ease }}
                className="fixed inset-y-0 left-0 z-50 flex w-full max-w-md flex-col overflow-y-auto bg-cream"
              >
                <Dialog.Title className="sr-only">Menú</Dialog.Title>
                <div className="flex h-[4.25rem] items-center justify-between px-5">
                  <Link href="/" onClick={close} aria-label="Ir al inicio">
                    <Wordmark className="text-[1.45rem]" />
                  </Link>
                  <Dialog.Close className="grid size-10 place-items-center text-ink" aria-label="Cerrar menú">
                    <X className="size-5" strokeWidth={1.2} />
                  </Dialog.Close>
                </div>

                <nav aria-label="Menú móvil" className="flex-1 px-6 pt-10">
                  <ul className="space-y-1">
                    {nav.map((item, index) => (
                      <motion.li
                        key={item.href}
                        initial={{ opacity: 0, x: -24 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.7, delay: 0.15 + index * 0.06, ease }}
                      >
                        <Link
                          href={item.href}
                          onClick={close}
                          className={cn(
                            "flex items-baseline justify-between border-b border-line py-4 font-serif text-[2rem] leading-none",
                            item.accent ? "text-bronze italic" : "text-ink",
                          )}
                        >
                          <span>
                            {item.label}
                            {(item.spark || item.accent) && <Sparkle className="mb-3 ml-2 inline-block size-3 text-gold-deep" />}
                          </span>
                          <ArrowUpRight className="size-4 text-taupe" strokeWidth={1.2} />
                        </Link>
                      </motion.li>
                    ))}
                  </ul>

                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5, duration: 0.8 }}
                    className="mt-10"
                  >
                    <MobileAccount onNavigate={close} />
                    <p className="eyebrow mt-10 text-[0.625rem] text-taupe">Categorías</p>
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {stocked.map((category) => (
                        <li key={category.slug}>
                          <Link
                            href={`/joyas/categoria/${category.slug}`}
                            onClick={close}
                            className="inline-flex h-9 items-center rounded-full border border-line px-4 text-[0.8125rem] text-ink transition-colors active:bg-ink active:text-cream"
                          >
                            {category.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                </nav>

                <div className="mt-10 border-t border-line bg-sand/60 px-6 py-8">
                  <p className="flex items-center gap-2 font-serif text-lg text-ink italic">
                    <Sparkle className="size-2.5 text-gold" /> {site.promise}
                  </p>
                  <div className="mt-6 flex gap-3">
                    <a
                      href={site.instagram}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-ivory px-4 text-[0.75rem] text-ink"
                    >
                      <InstagramIcon className="size-4" /> Instagram
                    </a>
                    <a
                      href={whatsappLink("Hola Caro Sáez, quiero hacer una consulta ✨")}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-ivory px-4 text-[0.75rem] text-ink"
                    >
                      <WhatsAppIcon className="size-4" /> WhatsApp
                    </a>
                  </div>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
