"use client";

import { Command } from "cmdk";
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, CornerDownLeft, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Wordmark } from "@/components/brand/logo";
import { Sparkle } from "@/components/brand/sparkle";
import { WhatsAppIcon } from "@/components/icons/social";
import { useCatalog } from "@/components/catalog-provider";
import { Highlight } from "@/components/search/highlight";
import { Price } from "@/components/ui/price";
import {
  bestsellers,
  categories,
  collections,
  getMaterial,
  materials,
  productHref,
  productsByCollection,
  searchProducts,
  type Product,
} from "@/lib/catalog";
import { pluralize } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { cn, normalize } from "@/lib/utils";
import { useUI } from "@/stores/ui";

const ease = [0.22, 1, 0.36, 1] as const;

const POPULAR_SEARCHES = ["argollas", "plata 925", "corazón", "perla", "regalo", "inicial"];
const MAX_RESULTS = 6;

type NavigateHandler = (event: ReactMouseEvent<HTMLAnchorElement>) => void;

/* ——— Atajos globales ——— */

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches("input, textarea, select, [role='textbox']");
}

/** ⌘K / Ctrl+K abre o cierra el buscador; "/" lo abre si no estás escribiendo en un campo. */
function useSearchShortcuts() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.repeat) return;
      const ui = useUI.getState();
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        ui.setSearchOpen(!ui.searchOpen);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !ui.searchOpen &&
        !isTypingTarget(event.target)
      ) {
        event.preventDefault();
        ui.openSearch();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

/* ——— Buscador ——— */

/** Buscador global: panel superior con resultados instantáneos y navegación por teclado (cmdk). */
export function SearchDialog() {
  const open = useUI((state) => state.searchOpen);
  const setOpen = useUI((state) => state.setSearchOpen);
  const inputRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();

  useSearchShortcuts();

  // Cualquier cambio de ruta (incluido atrás/adelante del navegador) cierra el panel.
  useEffect(() => {
    const ui = useUI.getState();
    if (ui.searchOpen) ui.setSearchOpen(false);
  }, [pathname]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[6px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease }}
              />
            </Dialog.Overlay>
            <Dialog.Content
              asChild
              forceMount
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                inputRef.current?.focus();
              }}
            >
              <motion.div
                initial={{ y: "-100%" }}
                animate={{ y: 0 }}
                exit={{ y: "-100%" }}
                transition={{ duration: 0.75, ease }}
                className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-cream shadow-[0_40px_90px_-40px_rgba(59,50,42,0.45)] md:h-auto md:max-h-[92dvh]"
              >
                <Dialog.Title className="sr-only">Buscar joyas</Dialog.Title>
                <Dialog.Description className="sr-only">
                  Escribe para ver joyas al instante. Usa las flechas para recorrer los resultados, Enter para abrir y
                  Escape para cerrar.
                </Dialog.Description>
                <SearchPanel inputRef={inputRef} onClose={() => setOpen(false)} />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function SearchPanel({ inputRef, onClose }: { inputRef: RefObject<HTMLInputElement | null>; onClose: () => void }) {
  const [query, setQuery] = useState("");
  // Selección controlada: al cambiar la búsqueda se vacía para que cmdk marque el primer resultado nuevo
  // (si no, conserva una joya anterior y la desplaza a la vista a mitad de la transición).
  const [selected, setSelected] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const term = query.trim();
  const { products: catalog } = useCatalog();
  const results = term ? searchProducts(catalog, term, 60) : [];
  const mode = !term ? "idle" : results.length > 0 ? "results" : "empty";

  // Cierra el panel al seguir un enlace (los clics con modificadores abren otra pestaña y lo dejan abierto).
  const handleNavigate: NavigateHandler = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    onClose();
  };

  const updateQuery = (value: string) => {
    setQuery(value);
    setSelected("");
    listRef.current?.scrollTo({ top: 0, left: 0 });
  };

  const applyQuery = (value: string) => {
    updateQuery(value);
    inputRef.current?.focus();
  };

  // Enter sobre un enlace: se delega en el propio <a> para conservar la navegación de next/link.
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const selected = event.currentTarget.querySelector('[cmdk-item][aria-selected="true"]');
    if (!(selected instanceof HTMLAnchorElement)) return;
    event.preventDefault();
    if (event.metaKey || event.ctrlKey) {
      window.open(selected.href, "_blank", "noopener");
      return;
    }
    selected.click();
  };

  const status =
    mode === "results"
      ? pluralize(results.length, "joya encontrada", "joyas encontradas")
      : mode === "empty"
        ? `No encontramos joyas para ${term}`
        : "";

  return (
    <Command
      label="Buscar joyas"
      shouldFilter={false}
      loop
      vimBindings={false}
      value={selected}
      onValueChange={setSelected}
      onKeyDown={handleKeyDown}
      className="flex min-h-0 flex-1 flex-col"
    >
      {/* Barra superior: replica la cabecera para que el panel se sienta parte del sitio */}
      <div className="container-luxe grid h-[4.25rem] shrink-0 grid-cols-[1fr_auto_1fr] items-center md:h-[5.25rem]">
        <p className="eyebrow hidden items-center gap-2.5 text-[0.625rem] text-taupe md:flex">
          <Sparkle className="size-2 text-gold" />
          Buscador
        </p>
        <Link
          href="/"
          onClick={handleNavigate}
          aria-label="Caro Sáez Joyas, ir al inicio"
          className="col-start-2 justify-self-center"
        >
          <Wordmark className="text-[1.6rem] md:text-[2.05rem]" />
        </Link>
        <Dialog.Close
          aria-label="Cerrar buscador"
          className="col-start-3 -mr-2 inline-flex h-10 items-center gap-3 justify-self-end px-2 text-ink transition-colors hover:text-bronze"
        >
          <span className="eyebrow hidden text-[0.625rem] md:inline">Cerrar</span>
          <X className="size-5" strokeWidth={1.2} />
        </Dialog.Close>
      </div>

      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.25, ease }}
        className="container-luxe shrink-0 pt-2 md:pt-4"
      >
        <div className="group/input relative flex items-center gap-4 border-b border-line pb-3 md:gap-6 md:pb-5">
          <Search aria-hidden className="size-5 shrink-0 text-bronze md:size-7" strokeWidth={1.1} />
          <Command.Input
            ref={inputRef}
            value={query}
            onValueChange={updateQuery}
            placeholder="¿Qué joya buscas?"
            maxLength={80}
            enterKeyHint="search"
            className="h-12 min-w-0 flex-1 bg-transparent font-serif text-[1.75rem] leading-none text-ink placeholder:text-taupe/45 focus:outline-none md:h-16 md:text-display-md"
          />
          {query && (
            <button
              type="button"
              onClick={() => applyQuery("")}
              className="eyebrow shrink-0 text-[0.625rem] text-taupe transition-colors hover:text-ink"
            >
              Limpiar
            </button>
          )}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -bottom-px h-px origin-left scale-x-0 bg-gold transition-transform duration-1000 ease-luxe group-focus-within/input:scale-x-100"
          />
        </div>
      </motion.div>

      <Command.List
        ref={listRef}
        label="Sugerencias y resultados"
        data-lenis-prevent
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: mode === "idle" ? 0.35 : 0, ease }}
          className="container-luxe pt-8 pb-12 md:pt-11 md:pb-14"
        >
          {mode === "idle" && <Suggestions onQuery={applyQuery} onNavigate={handleNavigate} />}
          {mode === "results" && (
            <Results term={term} results={results} onQuery={applyQuery} onNavigate={handleNavigate} />
          )}
          {mode === "empty" && <NoResults term={term} onQuery={applyQuery} onNavigate={handleNavigate} />}
        </motion.div>
      </Command.List>

      <KeyboardHints />
      <p aria-live="polite" className="sr-only">
        {status}
      </p>
    </Command>
  );
}

/* ——— Estados ——— */

function Suggestions({ onQuery, onNavigate }: { onQuery: (value: string) => void; onNavigate: NavigateHandler }) {
  const { products: catalog } = useCatalog();
  const favorites = bestsellers(catalog).slice(0, 4);
  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
      <div className="flex min-w-0 flex-col gap-12 lg:col-span-4 lg:gap-11">
        <PopularSearches onQuery={onQuery} />
        <CategoryLinks onNavigate={onNavigate} />
      </div>

      <div className="flex min-w-0 flex-col justify-between gap-10 lg:col-span-3">
        <CollectionLinks onNavigate={onNavigate} />
        <p className="hidden items-center gap-2 text-[0.75rem] text-taupe lg:flex">
          Atajo: pulsa <Kbd>/</Kbd> o <Kbd>⌘K</Kbd> desde cualquier página.
        </p>
      </div>

      <div className="min-w-0 lg:col-span-5">
        <Command.Group heading={<GroupHeading>Las más queridas</GroupHeading>}>
          <div className="flex flex-col">
            {favorites.map((product) => (
              <ProductRow key={product.slug} product={product} onNavigate={onNavigate} />
            ))}
          </div>
          <Command.Item asChild value="todas-las-joyas">
            <Link
              href="/joyas"
              onClick={onNavigate}
              className="group/all eyebrow mt-5 inline-flex items-center gap-2 text-[0.625rem] text-ink transition-colors data-[selected=true]:text-bronze"
            >
              <span className="link-underline group-data-[selected=true]/all:bg-[length:100%_1px]">Ver todas las joyas</span>
              <ArrowRight className="size-3" strokeWidth={1.25} />
            </Link>
          </Command.Item>
        </Command.Group>
      </div>
    </div>
  );
}

function Results({
  term,
  results,
  onQuery,
  onNavigate,
}: {
  term: string;
  results: Product[];
  onQuery: (value: string) => void;
  onNavigate: NavigateHandler;
}) {
  const shown = results.slice(0, MAX_RESULTS);
  const related = relatedDestinations(term);

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
      <div className="min-w-0 lg:col-span-8">
        <Command.Group
          heading={
            <GroupHeading>
              Joyas <span className="text-taupe/70">· {pluralize(results.length, "resultado", "resultados")}</span>
            </GroupHeading>
          }
        >
          <div className="grid gap-x-10 md:grid-cols-2">
            {shown.map((product) => (
              <motion.div
                key={product.slug}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease }}
              >
                <ProductRow product={product} term={term} onNavigate={onNavigate} />
              </motion.div>
            ))}
          </div>
        </Command.Group>

        <Command.Item asChild value={`todos:${term}`}>
          <Link
            href={`/joyas?q=${encodeURIComponent(term)}`}
            onClick={onNavigate}
            className="group/all mt-8 flex h-14 items-center justify-between gap-4 rounded-[2px] border border-ink/20 px-5 text-ink transition-colors duration-500 ease-luxe data-[selected=true]:border-ink data-[selected=true]:bg-ink data-[selected=true]:text-cream"
          >
            <span className="eyebrow truncate text-[0.625rem]">
              Ver todos los resultados <span className="hidden normal-case tracking-normal sm:inline">· “{term}”</span>
            </span>
            <span className="flex shrink-0 items-center gap-3 text-[0.75rem] text-taupe tabular-nums transition-colors group-data-[selected=true]/all:text-cream/75">
              {results.length}
              <ArrowRight className="size-3.5" strokeWidth={1.25} />
            </span>
          </Link>
        </Command.Item>
      </div>

      <aside className="flex min-w-0 flex-col gap-10 lg:col-span-4 lg:border-l lg:border-line lg:pl-10">
        {related.length > 0 && (
          <Command.Group heading={<GroupHeading>Explorar</GroupHeading>}>
            <div className="flex flex-col">
              {related.map((destination) => (
                <Command.Item key={destination.href} asChild value={`explorar:${destination.href}`}>
                  <Link
                    href={destination.href}
                    onClick={onNavigate}
                    className="group/dest flex items-center justify-between gap-4 border-b border-line py-3 text-ink transition-colors data-[selected=true]:text-bronze"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-serif text-[1.125rem] leading-snug group-data-[selected=true]/dest:italic">
                        <Highlight text={destination.label} query={term} />
                      </span>
                      <span className="eyebrow mt-1 block text-[0.5625rem] text-taupe">{destination.kind}</span>
                    </span>
                    <ArrowUpRight className="size-4 shrink-0 text-taupe" strokeWidth={1.2} />
                  </Link>
                </Command.Item>
              ))}
            </div>
          </Command.Group>
        )}
        <PopularSearches onQuery={onQuery} exclude={term} heading="También buscan" />
        <HelpLink term={term} />
      </aside>
    </div>
  );
}

function NoResults({
  term,
  onQuery,
  onNavigate,
}: {
  term: string;
  onQuery: (value: string) => void;
  onNavigate: NavigateHandler;
}) {
  const { products: catalog } = useCatalog();
  const favorites = bestsellers(catalog).slice(0, 4);
  return (
    <div className="grid gap-14 lg:grid-cols-12 lg:gap-10">
      <div className="min-w-0 lg:col-span-6 lg:pr-6">
        <p className="eyebrow flex items-center gap-2.5 text-[0.625rem] text-taupe">
          <Sparkle className="size-2 text-gold" />
          Sin resultados
        </p>
        <p className="mt-5 font-serif text-display-sm text-ink">
          No encontramos joyas para <em className="break-words text-bronze">“{term}”</em>
        </p>
        <p className="mt-4 max-w-md text-[0.875rem] leading-relaxed text-taupe">
          Revisa cómo lo escribiste o prueba con algo más simple, como el tipo de joya, el material o la ocasión.
        </p>
        <div className="mt-9">
          <PopularSearches onQuery={onQuery} heading="Prueba con" />
        </div>
        <div className="mt-10">
          <HelpLink term={term} />
        </div>
      </div>

      <div className="min-w-0 lg:col-span-6 lg:border-l lg:border-line lg:pl-10">
        <Command.Group heading={<GroupHeading>Quizás te encante</GroupHeading>}>
          <div className="flex flex-col">
            {favorites.map((product) => (
              <ProductRow key={product.slug} product={product} onNavigate={onNavigate} />
            ))}
          </div>
        </Command.Group>
      </div>
    </div>
  );
}

/* ——— Piezas ——— */

function GroupHeading({ children }: { children: ReactNode }) {
  return <span className="eyebrow mb-5 block text-[0.625rem] text-taupe">{children}</span>;
}

function PopularSearches({
  onQuery,
  exclude,
  heading = "Búsquedas populares",
}: {
  onQuery: (value: string) => void;
  exclude?: string;
  heading?: string;
}) {
  const excluded = exclude ? normalize(exclude) : "";
  const terms = POPULAR_SEARCHES.filter((term) => normalize(term) !== excluded);
  return (
    <Command.Group heading={<GroupHeading>{heading}</GroupHeading>}>
      <div className="flex flex-wrap gap-2">
        {terms.map((term) => (
          <Command.Item
            key={term}
            value={`popular:${term}`}
            onSelect={() => onQuery(term)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-line bg-ivory/70 px-4 text-[0.8125rem] text-ink transition-colors duration-300 select-none data-[selected=true]:border-ink/35 data-[selected=true]:bg-ivory"
          >
            <Search aria-hidden className="size-3 text-taupe" strokeWidth={1.4} />
            {term}
          </Command.Item>
        ))}
      </div>
    </Command.Group>
  );
}

/** Categorías como medallones fotográficos, igual que la referencia móvil del brand board. */
function CategoryLinks({ onNavigate }: { onNavigate: NavigateHandler }) {
  const { products } = useCatalog();
  const stocked = categories.filter((category) => products.some((product) => product.category === category.slug));
  return (
    <Command.Group heading={<GroupHeading>Categorías</GroupHeading>}>
      <div className="grid gap-3 sm:gap-5" style={{ gridTemplateColumns: `repeat(${Math.max(stocked.length, 1)}, minmax(0, 1fr))` }}>
        {stocked.map((category) => (
          <Command.Item key={category.slug} asChild value={`categoria:${category.slug}`}>
            <Link
              href={`/joyas/categoria/${category.slug}`}
              onClick={onNavigate}
              className="group/cat flex min-w-0 flex-col items-center gap-2.5 text-ink transition-colors duration-300 data-[selected=true]:text-bronze"
            >
              <span className="relative aspect-square w-full max-w-[4.5rem] overflow-hidden rounded-full bg-sand ring-1 ring-line ring-offset-2 ring-offset-cream transition-[box-shadow] duration-500 group-data-[selected=true]/cat:ring-gold">
                <Image
                  src={category.image}
                  alt=""
                  fill
                  sizes="72px"
                  placeholder="blur"
                  className="object-cover transition-transform duration-700 ease-luxe group-data-[selected=true]/cat:scale-110"
                />
              </span>
              <span className="max-w-full truncate text-[0.75rem] tracking-[0.02em]">{category.name}</span>
            </Link>
          </Command.Item>
        ))}
      </div>
    </Command.Group>
  );
}

function CollectionLinks({ onNavigate }: { onNavigate: NavigateHandler }) {
  const { products: catalog } = useCatalog();
  return (
    <Command.Group heading={<GroupHeading>Colecciones</GroupHeading>}>
      <div className="flex flex-col gap-1">
        {collections.map((collection) => (
          <Command.Item key={collection.slug} asChild value={`coleccion:${collection.slug}`}>
            <Link
              href={`/colecciones/${collection.slug}`}
              onClick={onNavigate}
              className="group/col flex items-center gap-3 py-1.5 text-ink transition-colors duration-300 data-[selected=true]:text-bronze"
            >
              <span className="flex min-w-0 flex-col">
                <span className="font-serif text-[1.65rem] leading-tight group-data-[selected=true]/col:italic">
                  {collection.name}
                </span>
                <span className="eyebrow mt-1 text-[0.5625rem] text-taupe">
                  {collection.eyebrow} · {pluralize(productsByCollection(catalog, collection.slug).length, "joya", "joyas")}
                </span>
              </span>
              <Sparkle className="size-2 -translate-x-2 text-gold opacity-0 transition duration-500 ease-luxe group-data-[selected=true]/col:translate-x-0 group-data-[selected=true]/col:opacity-100" />
            </Link>
          </Command.Item>
        ))}
      </div>
    </Command.Group>
  );
}

function ProductRow({
  product,
  term = "",
  onNavigate,
}: {
  product: Product;
  term?: string;
  onNavigate: NavigateHandler;
}) {
  const material = getMaterial(product.material);
  return (
    <Command.Item asChild value={`producto:${product.slug}`}>
      <Link
        href={productHref(product)}
        onClick={onNavigate}
        className="group/row -mx-3 flex items-center gap-4 rounded-[3px] px-3 py-2.5 transition-colors duration-300 data-[selected=true]:bg-sand/80"
      >
        <span className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-[2px] bg-sand md:w-16">
          <Image
            src={product.images[0]}
            alt=""
            fill
            sizes="64px"
            placeholder="blur"
            className="object-cover transition-transform duration-700 ease-luxe group-data-[selected=true]/row:scale-[1.06]"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="eyebrow truncate text-[0.5625rem] text-taupe">{material?.short}</span>
          <span className="mt-1.5 truncate font-serif text-[1.0625rem] leading-snug text-ink">
            <Highlight text={product.name} query={term} />
          </span>
          <Price amount={product.price} compareAt={product.compareAtPrice} className="mt-1 text-[0.8125rem] text-ink/80" />
        </span>
        <ArrowUpRight
          aria-hidden
          className="size-4 shrink-0 -translate-x-1 text-bronze opacity-0 transition duration-500 ease-luxe group-data-[selected=true]/row:translate-x-0 group-data-[selected=true]/row:opacity-100"
          strokeWidth={1.2}
        />
      </Link>
    </Command.Item>
  );
}

function HelpLink({ term }: { term: string }) {
  return (
    <Command.Item asChild value="ayuda-whatsapp">
      <a
        href={whatsappLink(`Hola Caro Sáez, estoy buscando ${term ? `“${term}”` : "una joya especial"} ✨`)}
        target="_blank"
        rel="noreferrer"
        className="group/help flex items-center gap-4 rounded-[3px] border border-line bg-ivory/70 p-4 transition-colors duration-300 data-[selected=true]:border-ink/30 data-[selected=true]:bg-ivory"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-beige text-bronze">
          <WhatsAppIcon className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block font-serif text-[1rem] text-ink">¿Buscas algo especial?</span>
          <span className="mt-0.5 block text-[0.75rem] text-taupe">Te ayudamos a elegir por WhatsApp.</span>
        </span>
      </a>
    </Command.Item>
  );
}

function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-grid h-5 min-w-5 place-items-center rounded-[2px] border border-line bg-ivory/70 px-1 font-sans text-[0.5625rem] tracking-wider text-taupe [&_svg]:size-2.5",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

function KeyboardHints() {
  return (
    <div aria-hidden className="hidden shrink-0 border-t border-line md:block">
      <div className="container-luxe flex h-11 items-center justify-between text-[0.6875rem] text-taupe">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-1.5">
            <Kbd>
              <ArrowUp strokeWidth={1.5} />
            </Kbd>
            <Kbd>
              <ArrowDown strokeWidth={1.5} />
            </Kbd>
            <span className="ml-1">para moverte</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>
              <CornerDownLeft strokeWidth={1.5} />
            </Kbd>
            <span className="ml-1">para abrir</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>esc</Kbd>
            <span className="ml-1">para cerrar</span>
          </span>
        </div>
        <p className="flex items-center gap-2">
          <Sparkle className="size-1.5 text-gold" />
          Cada joya llega en su caja de regalo
        </p>
      </div>
    </div>
  );
}

/* ——— Utilidades ——— */

type Destination = { href: string; label: string; kind: string };

/** Categorías, colecciones y materiales cuyo nombre coincide con la búsqueda (sin tildes). */
function relatedDestinations(term: string): Destination[] {
  const terms = normalize(term)
    .split(/\s+/)
    .filter((part) => part.length >= 3);
  if (terms.length === 0) return [];
  const matches = (...labels: string[]) =>
    labels.some((label) => {
      const folded = normalize(label);
      return terms.some((part) => folded.includes(part) || part.startsWith(folded));
    });

  const destinations: Destination[] = [
    ...categories
      .filter((category) => matches(category.name))
      .map((category) => ({ href: `/joyas/categoria/${category.slug}`, label: category.name, kind: "Categoría" })),
    ...collections
      .filter((collection) => matches(collection.name, collection.eyebrow))
      .map((collection) => ({
        href: `/colecciones/${collection.slug}`,
        label: `Colección ${collection.name}`,
        kind: collection.eyebrow,
      })),
    ...materials
      .filter((material) => matches(material.name))
      .map((material) => ({ href: `/joyas?material=${material.slug}`, label: material.name, kind: "Material" })),
  ];
  return destinations.slice(0, 4);
}
