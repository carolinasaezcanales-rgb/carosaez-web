"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { useAttending } from "@/components/help/use-attending";
import { useUI } from "@/stores/ui";

const ease = [0.22, 1, 0.36, 1] as const;

/** Botón flotante "Ayuda": abre el centro de ayuda. Se esconde cuando otro panel está abierto y en el checkout. */
export function HelpLauncher() {
  const pathname = usePathname();
  const helpOpen = useUI((s) => s.helpOpen);
  const cartOpen = useUI((s) => s.cartOpen);
  const searchOpen = useUI((s) => s.searchOpen);
  const menuOpen = useUI((s) => s.menuOpen);
  const openHelp = useUI((s) => s.openHelp);
  const [ready, setReady] = useState(false);
  const open = useAttending();

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 900);
    return () => clearTimeout(timer);
  }, []);

  const onProduct = /^\/joyas\/(?!categoria\/)[^/]+$/.test(pathname);
  const hidden = helpOpen || cartOpen || searchOpen || menuOpen || pathname.startsWith("/checkout") || pathname.startsWith("/ayuda/t/");

  return (
    <AnimatePresence>
      {ready && !hidden && (
        <motion.button
          key="help-launcher"
          type="button"
          onClick={() => openHelp()}
          aria-label="Abrir el centro de ayuda"
          initial={{ opacity: 0, y: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96, transition: { duration: 0.25, ease } }}
          transition={{ duration: 0.7, ease }}
          className={`group fixed right-4 z-40 flex h-12 items-center gap-2.5 rounded-full bg-ink pr-5 pl-3.5 text-cream shadow-[0_22px_48px_-20px_rgba(59,50,42,0.7)] transition-colors duration-500 ease-luxe hover:bg-bronze md:right-7 ${
            onProduct ? "bottom-[5.5rem] md:bottom-7" : "bottom-4 md:bottom-7"
          }`}
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
        >
          <span className="relative grid size-6 place-items-center">
            <Sparkle className="size-3.5 text-gold-light transition-transform duration-700 ease-luxe group-hover:rotate-45" />
            <span
              aria-hidden
              className={`absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-ink ${open ? "bg-[#7fb77e]" : "bg-taupe"}`}
            />
          </span>
          <span className="eyebrow text-[0.625rem] text-cream">Ayuda</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
