"use client";

import { Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { Fragment, useDeferredValue, useEffect, useId, useState, type ReactNode } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { RichText } from "@/components/content/rich-text";
import { SectionNav } from "@/components/content/section-nav";
import { WhatsAppIcon } from "@/components/icons/social";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { buttonStyles } from "@/components/ui/button";
import { faqGroups, plainAnswer, type FaqGroup } from "@/lib/faq";
import { whatsappLink } from "@/lib/site";
import { normalize } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/** Resalta los términos buscados (sin distinguir tildes ni mayúsculas). */
function highlight(text: string, terms: string[]): ReactNode {
  if (terms.length === 0) return text;
  const haystack = text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  // Solo es seguro mapear índices si normalizar no cambió el largo del texto.
  if (haystack.length !== text.length) return text;
  const marks = new Array<boolean>(text.length).fill(false);
  for (const term of terms) {
    let from = haystack.indexOf(term);
    while (from !== -1) {
      for (let index = from; index < from + term.length; index += 1) marks[index] = true;
      from = haystack.indexOf(term, from + term.length);
    }
  }
  const nodes: ReactNode[] = [];
  let start = 0;
  for (let index = 1; index <= text.length; index += 1) {
    if (index === text.length || marks[index] !== marks[start]) {
      const chunk = text.slice(start, index);
      nodes.push(
        marks[start] ? (
          <mark key={start} className="rounded-[2px] bg-gold/25 px-0.5 text-ink">
            {chunk}
          </mark>
        ) : (
          <Fragment key={start}>{chunk}</Fragment>
        ),
      );
      start = index;
    }
  }
  return nodes;
}

/** Abre la pregunta indicada en el hash de la URL (p. ej. /preguntas-frecuentes#envio-gratis). */
function useOpenFromHash() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const item = document.getElementById(id);
      item?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click();
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
}

/** Preguntas frecuentes agrupadas con buscador, navegación por anclas y acordeones. */
export function FaqExplorer({ groups = faqGroups }: { groups?: FaqGroup[] }) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const inputId = useId();
  useOpenFromHash();

  const terms = normalize(deferredQuery).split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  const filtered = groups
    .map((group) => ({
      ...group,
      items: searching
        ? group.items.filter((item) => {
            const haystack = normalize(`${item.question} ${plainAnswer(item)}`);
            return terms.every((term) => haystack.includes(term));
          })
        : group.items,
    }))
    .filter((group) => group.items.length > 0);
  const total = filtered.reduce((sum, group) => sum + group.items.length, 0);
  // Con una búsqueda de 3+ letras se despliegan las coincidencias para ver por qué aparecen.
  const expandMatches = normalize(deferredQuery).length >= 3;

  const navItems = filtered.map((group) => ({
    id: group.id,
    label: group.title,
    meta: String(group.items.length),
  }));

  const search = (
    <div className="group relative">
      <label htmlFor={inputId} className="sr-only">
        Buscar en preguntas frecuentes
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-0 size-4 -translate-y-1/2 text-taupe transition-colors group-focus-within:text-bronze"
        strokeWidth={1.25}
      />
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Busca tu pregunta…"
        autoComplete="off"
        className="h-12 w-full border-b border-ink/20 bg-transparent pr-9 pl-7 text-[0.9375rem] text-ink transition-colors placeholder:text-taupe/70 focus:border-ink focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery("")}
          aria-label="Borrar búsqueda"
          className="absolute top-1/2 right-0 grid size-8 -translate-y-1/2 place-items-center text-taupe transition-colors hover:text-ink"
        >
          <X className="size-4" strokeWidth={1.25} />
        </button>
      )}
    </div>
  );

  return (
    <div className="grid gap-x-8 gap-y-10 lg:grid-cols-12">
      <aside className="min-w-0 lg:col-span-3">
        <div className="lg:sticky lg:top-36">
          {search}
          <p aria-live="polite" className="mt-3 h-4 text-[0.6875rem] text-taupe">
            {searching ? (total === 1 ? "1 resultado" : `${total} resultados`) : ""}
          </p>
          <SectionNav
            items={navItems}
            label="Temas de ayuda"
            title="Temas"
            className="mt-8 hidden lg:block"
          />
          <SectionNav items={navItems} label="Temas de ayuda" variant="chips" className="mt-4 lg:hidden" />
          <div className="mt-12 hidden rounded-[3px] border border-line bg-ivory/70 p-6 lg:block">
            <Sparkle className="size-2.5 text-gold" />
            <p className="mt-4 font-serif text-[1.2rem] leading-snug text-ink">¿No encuentras tu respuesta?</p>
            <p className="mt-2 text-[0.8125rem] leading-relaxed text-taupe">
              Escríbenos y te ayudamos personalmente.
            </p>
            <a
              href={whatsappLink("Hola Caro Sáez, tengo una pregunta")}
              target="_blank"
              rel="noreferrer"
              className="eyebrow mt-5 inline-flex items-center gap-2 text-[0.625rem] text-ink link-underline"
            >
              <WhatsAppIcon className="size-3.5" /> WhatsApp
            </a>
          </div>
        </div>
      </aside>

      <div className="min-w-0 lg:col-span-8 lg:col-start-5">
        <AnimatePresence mode="popLayout" initial={false}>
          {filtered.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease }}
              className="flex flex-col items-center rounded-[3px] border border-line bg-ivory/60 px-6 py-20 text-center"
            >
              <Sparkle className="size-3 text-gold" />
              <p className="mt-6 font-serif text-display-sm text-ink">
                No encontramos resultados para <em className="text-bronze">“{deferredQuery.trim()}”</em>
              </p>
              <p className="mt-4 max-w-sm text-[0.875rem] leading-relaxed text-taupe">
                Prueba con otras palabras, como “envío”, “talla” o “cambio”, o escríbenos y te respondemos.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={() => setQuery("")} className={buttonStyles({ variant: "outline" })}>
                  Ver todas las preguntas
                </button>
                <Link href="/contacto" className={buttonStyles()}>
                  Contáctanos
                </Link>
              </div>
            </motion.div>
          ) : (
            filtered.map((group) => {
              const index = groups.findIndex((entry) => entry.id === group.id);
              return (
                <motion.section
                  key={group.id}
                  layout="position"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, ease }}
                  id={group.id}
                  tabIndex={-1}
                  aria-labelledby={`${group.id}-titulo`}
                  className="scroll-mt-32 pb-16 focus:outline-none last:pb-0 md:pb-20"
                >
                  <div className="flex items-end justify-between gap-6 border-b border-ink/15 pb-5">
                    <div className="min-w-0">
                      <span aria-hidden className="font-serif text-[0.95rem] text-bronze italic tabular-nums">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h2 id={`${group.id}-titulo`} className="mt-2 font-serif text-display-sm text-ink">
                        {group.title}
                      </h2>
                      <p className="mt-1.5 text-[0.8125rem] text-taupe">{group.description}</p>
                    </div>
                    <span className="eyebrow hidden shrink-0 pb-1 text-[0.5625rem] text-taupe sm:block">
                      {group.items.length === 1 ? "1 pregunta" : `${group.items.length} preguntas`}
                    </span>
                  </div>
                  <Accordion
                    key={expandMatches ? `q-${terms.join("-")}` : "all"}
                    type="multiple"
                    defaultValue={expandMatches ? group.items.map((item) => item.id) : undefined}
                  >
                    {group.items.map((item) => (
                      <AccordionItem key={item.id} value={item.id} id={item.id} className="scroll-mt-32">
                        <AccordionTrigger className="py-6 text-[1.125rem] leading-snug md:text-[1.2rem]">
                          <span>{highlight(item.question, terms)}</span>
                        </AccordionTrigger>
                        <AccordionContent className="max-w-2xl space-y-3 pr-8 text-[0.9375rem] leading-[1.8]">
                          {item.answer.map((paragraph) => (
                            <p key={paragraph}>
                              <RichText text={paragraph} />
                            </p>
                          ))}
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </motion.section>
              );
            })
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
