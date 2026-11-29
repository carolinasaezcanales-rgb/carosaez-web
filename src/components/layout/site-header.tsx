"use client";

import { Heart, Search, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AccountButton } from "@/components/account/account-button";
import { Wordmark } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import { MegaMenu } from "@/components/layout/mega-menu";
import { useMainNav } from "@/components/layout/use-main-nav";
import { cn } from "@/lib/utils";
import { useCartSummary } from "@/stores/cart";
import { useUI } from "@/stores/ui";
import { useWishlist } from "@/stores/wishlist";

const ease = [0.22, 1, 0.36, 1] as const;

function CountBadge({ count }: { count: number }) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.span
          key={count}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 22 }}
          className="absolute top-1 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bronze px-1 text-[0.5625rem] leading-none font-semibold text-cream tabular-nums"
        >
          {count}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);

  const { count } = useCartSummary();
  const wishlistCount = useWishlist((state) => state.slugs.length);
  const openCart = useUI((state) => state.openCart);
  const openSearch = useUI((state) => state.openSearch);
  const setMenuOpen = useUI((state) => state.setMenuOpen);

  useMotionValueEvent(scrollY, "change", (current) => {
    const previous = scrollY.getPrevious() ?? 0;
    setScrolled(current > 12);
    setHidden(current > 260 && current > previous && !megaOpen);
  });

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const nav = useMainNav();

  return (
    <motion.header
      animate={{ y: hidden ? "-100%" : "0%" }}
      transition={{ duration: 0.55, ease }}
      onMouseLeave={() => setMegaOpen(false)}
      className={cn(
        "sticky top-0 z-40 border-b transition-[background-color,border-color] duration-500",
        scrolled || megaOpen ? "border-line bg-cream/88 backdrop-blur-xl" : "border-transparent bg-cream",
      )}
    >
      <div className="container-luxe relative grid h-[4.25rem] grid-cols-[1fr_auto_1fr] items-center md:h-[5.25rem]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menú"
            className="-ml-2 grid size-10 place-items-center text-ink lg:hidden"
          >
            <span aria-hidden className="flex w-5 flex-col gap-[5px]">
              <span className="h-px w-full bg-current" />
              <span className="h-px w-3/5 bg-current" />
            </span>
          </button>
          <button
            type="button"
            onClick={openSearch}
            aria-label="Buscar joyas"
            className="grid size-10 place-items-center text-ink lg:hidden"
          >
            <Search className="size-[1.1rem]" strokeWidth={1.25} />
          </button>
          <button
            type="button"
            onClick={openSearch}
            className="group hidden items-center gap-3 text-taupe transition-colors hover:text-ink lg:inline-flex"
          >
            <Search className="size-4" strokeWidth={1.25} />
            <span className="eyebrow text-[0.625rem]">Buscar</span>
            <kbd className="rounded-[2px] border border-line px-1.5 py-0.5 font-sans text-[0.5625rem] tracking-wider text-taupe/80 transition-colors group-hover:border-beige">
              ⌘K
            </kbd>
          </button>
        </div>

        <Link href="/" aria-label="Caro Sáez Joyas, ir al inicio" className="justify-self-center">
          <Wordmark className="text-[1.6rem] md:text-[2.05rem]" />
        </Link>

        <div className="flex items-center justify-end gap-0.5">
          <AccountButton />
          <Link
            href="/favoritos"
            aria-label={`Favoritos (${wishlistCount})`}
            className="relative grid size-10 place-items-center text-ink transition-colors hover:text-bronze"
          >
            <Heart className="size-[1.15rem]" strokeWidth={1.25} />
            <CountBadge count={wishlistCount} />
          </Link>
          <button
            type="button"
            onClick={openCart}
            aria-label={`Abrir bolsa de compras (${count})`}
            className="relative -mr-2 grid size-10 place-items-center text-ink transition-colors hover:text-bronze"
          >
            <ShoppingBag className="size-[1.15rem]" strokeWidth={1.25} />
            <CountBadge count={count} />
          </button>
        </div>
      </div>

      <nav aria-label="Principal" className="hidden lg:block">
        <ul className="flex h-11 items-center justify-center gap-10 xl:gap-14">
          {nav.map((item) => {
            const active = isActive(item.href);
            return (
              <li key={item.href} onMouseEnter={() => setMegaOpen(item.href === "/joyas")}>
                <Link
                  href={item.href}
                  onClick={() => setMegaOpen(false)}
                  onFocus={() => setMegaOpen(item.href === "/joyas")}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "eyebrow relative block py-2 text-[0.6875rem] transition-colors duration-300 hover:text-ink",
                    // El enlace de la campaña vigente va destacado (bronce y más peso).
                    item.accent ? "font-semibold text-bronze" : active ? "text-ink" : "text-taupe",
                  )}
                >
                  {(item.spark || item.accent) && <Sparkle className="mr-1.5 mb-[0.2em] inline-block size-2 text-gold-deep" />}
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-x-[0.14em] -bottom-px h-px bg-gold"
                      transition={{ duration: 0.6, ease }}
                    />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <AnimatePresence>{megaOpen && <MegaMenu onNavigate={() => setMegaOpen(false)} />}</AnimatePresence>
    </motion.header>
  );
}
