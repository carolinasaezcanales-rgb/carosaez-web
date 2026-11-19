import { Mail } from "lucide-react";
import type { ReactNode } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { SectionNav } from "@/components/content/section-nav";
import { Reveal } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { site } from "@/lib/site";

export type LegalSection = { id: string; title: string; content: ReactNode };

/** Estilos de prosa para textos legales (sin plugin de tipografía). */
const prose =
  "text-[0.9375rem] leading-[1.85] text-ink/80 [&_a]:text-ink [&_a]:underline [&_a]:decoration-gold/70 [&_a]:underline-offset-4 [&_a:hover]:text-bronze [&_li]:relative [&_li]:pl-5 [&_li]:before:absolute [&_li]:before:top-[0.8em] [&_li]:before:left-0 [&_li]:before:size-1 [&_li]:before:rounded-full [&_li]:before:bg-gold [&_p+p]:mt-4 [&_p+ul]:mt-4 [&_strong]:font-medium [&_strong]:text-ink [&_ul]:space-y-2.5 [&_ul+p]:mt-4";

/**
 * Documento legal: resumen "en simple", índice lateral con la sección activa y secciones numeradas.
 * El contenido vive en cada página como datos editables.
 */
export function LegalDocument({
  sections,
  summary,
  updatedAt,
}: {
  sections: LegalSection[];
  /** Puntos clave en lenguaje simple. */
  summary: string[];
  /** Fecha de la última actualización, como texto (p. ej. "30 de octubre de 2026"). */
  updatedAt: string;
}) {
  return (
    <section aria-label="Documento" className="pb-24 md:pb-36">
      <Container className="grid gap-x-8 gap-y-12 lg:grid-cols-12">
        <aside className="min-w-0 lg:col-span-3">
          <div className="lg:sticky lg:top-36">
            <p className="eyebrow text-[0.5625rem] text-taupe">Última actualización</p>
            <p className="mt-2 font-serif text-[1.1rem] text-ink">{updatedAt}</p>
            <SectionNav
              items={sections.map((section) => ({ id: section.id, label: section.title }))}
              label="Índice del documento"
              title="Contenido"
              numbered
              className="mt-10 hidden lg:block"
            />
          </div>
        </aside>

        <div className="lg:col-span-8 lg:col-start-5 xl:col-span-7 xl:col-start-5">
          <Reveal className="rounded-[3px] border border-line bg-ivory/70 p-7 md:p-9">
            <p className="eyebrow flex items-center gap-3 text-[0.5625rem] text-bronze">
              <Sparkle className="size-2" /> En simple
            </p>
            <ul className="mt-5 space-y-3">
              {summary.map((point) => (
                <li key={point} className="flex gap-3 text-[0.9rem] leading-relaxed text-ink/85">
                  <span aria-hidden className="mt-[0.7em] h-px w-3 shrink-0 bg-gold" />
                  {point}
                </li>
              ))}
            </ul>
          </Reveal>

          <div className="mt-14">
            {sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                tabIndex={-1}
                aria-labelledby={`${section.id}-titulo`}
                className="scroll-mt-32 border-t border-line py-10 first:border-t-0 first:pt-0 focus:outline-none md:py-12"
              >
                <h2 id={`${section.id}-titulo`} className="flex gap-4 font-serif text-[1.5rem] leading-snug text-ink md:text-[1.75rem]">
                  <span aria-hidden className="w-8 shrink-0 text-bronze italic tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {section.title}
                </h2>
                <div className={`mt-5 md:pl-12 ${prose}`}>{section.content}</div>
              </section>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-4 rounded-[3px] bg-sand/70 p-7 sm:flex-row sm:items-center sm:justify-between md:p-9">
            <p className="font-serif text-[1.2rem] leading-snug text-ink">¿Tienes dudas sobre este documento?</p>
            <a
              href={`mailto:${site.email}`}
              className="eyebrow inline-flex items-center gap-2.5 text-[0.625rem] text-ink link-underline"
            >
              <Mail aria-hidden className="size-3.5" strokeWidth={1.25} />
              {site.email}
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}
