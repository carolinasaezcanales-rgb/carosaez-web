import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { collectionTransitionName, firstSentence } from "@/components/collections/transition";
import type { Collection } from "@/lib/catalog";
import { cn } from "@/lib/utils";

/**
 * Pieza editorial que interrumpe la grilla (ocupa dos columnas):
 * en móvil la foto lleva el texto encima; desde md se divide en foto + texto.
 */
export function PromoTile({ collection, count, className }: { collection: Collection; count: number; className?: string }) {
  return (
    <Link
      href={`/colecciones/${collection.slug}`}
      className={cn(
        "group relative grid h-full overflow-hidden rounded-[3px] bg-sand text-ivory md:grid-cols-2 md:text-ink",
        className,
      )}
    >
      <ViewTransition name={collectionTransitionName(collection.slug)} share="morph" default="none">
        <div className="relative aspect-[4/5] overflow-hidden md:aspect-auto md:min-h-full">
          <Image
            src={collection.image}
            alt={`Colección ${collection.name}: ${collection.tagline}`}
            fill
            placeholder="blur"
            sizes="(min-width: 1536px) 340px, (min-width: 1024px) 23vw, (min-width: 768px) 31vw, 92vw"
            className="object-cover transition-transform duration-[1600ms] ease-luxe group-hover:scale-[1.045]"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/15 to-transparent md:hidden"
          />
        </div>
      </ViewTransition>

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-start p-6 md:static md:items-center md:justify-center md:bg-[radial-gradient(120%_90%_at_50%_0%,var(--color-ivory),var(--color-sand))] md:px-8 md:py-12 md:text-center">
        <Sparkle className="hidden size-3 text-gold md:block" />
        <p className="eyebrow text-[0.5625rem] text-ivory/85 md:mt-6 md:text-taupe">
          Colección · {collection.eyebrow}
        </p>
        <h3 className="mt-3 font-serif text-display-md leading-none md:mt-4">{collection.name}</h3>
        <p className="mt-4 hidden max-w-[17rem] text-[0.875rem] leading-relaxed text-taupe md:block">
          {firstSentence(collection.description)}
        </p>
        <span className="eyebrow mt-6 inline-flex items-center gap-2 text-[0.5625rem] md:mt-8 md:text-ink">
          <span className="link-underline group-hover:bg-[length:100%_1px] group-hover:[background-position:0%_100%]">
            Descubrir {count > 0 ? `${count} joyas` : "la colección"}
          </span>
          <ArrowRight
            aria-hidden
            strokeWidth={1.25}
            className="size-3 transition-transform duration-500 ease-luxe group-hover:translate-x-1"
          />
        </span>
      </div>
    </Link>
  );
}
