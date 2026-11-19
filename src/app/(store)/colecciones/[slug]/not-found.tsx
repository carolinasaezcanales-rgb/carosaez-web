import Link from "next/link";
import { Sparkle } from "@/components/brand/sparkle";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { collections } from "@/lib/catalog";

/** Colección inexistente: se ofrece un camino hacia las tres reales. */
export default function CollectionNotFound() {
  return (
    <section className="py-28 md:py-40">
      <Container className="flex flex-col items-center text-center">
        <span className="grid size-16 place-items-center rounded-full border border-line bg-ivory/70">
          <Sparkle className="size-4 animate-twinkle text-gold" />
        </span>
        <p className="eyebrow mt-10 text-taupe">Colección no encontrada</p>
        <h1 className="mt-5 max-w-2xl font-serif text-display-lg text-ink">
          Esta colección <em className="text-bronze">no existe</em> (todavía)
        </h1>
        <p className="mt-6 max-w-md text-[0.9375rem] leading-relaxed text-taupe">
          Quizás el enlace cambió. Te invitamos a conocer nuestras colecciones actuales:
        </p>
        <ul className="mt-10 flex flex-wrap justify-center gap-x-10 gap-y-4">
          {collections.map((collection) => (
            <li key={collection.slug}>
              <Link
                href={`/colecciones/${collection.slug}`}
                className="font-serif text-[1.75rem] text-ink transition-colors hover:text-bronze hover:italic"
              >
                {collection.name}
              </Link>
            </li>
          ))}
        </ul>
        <ButtonLink href="/joyas" variant="outline" className="mt-12">
          Ver todas las joyas
        </ButtonLink>
      </Container>
    </section>
  );
}
