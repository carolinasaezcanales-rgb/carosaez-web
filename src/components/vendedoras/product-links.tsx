"use client";

import { Check, Copy, Search } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { WhatsAppIcon } from "@/components/icons/social";
import { useCatalog } from "@/components/catalog-provider";
import { BigField, BigInput } from "@/components/vendedoras/fields";
import { copyText } from "@/components/vendedoras/clipboard";
import { BigButton } from "@/components/vendedoras/ui";
import { getMaterial, searchProducts, type Product } from "@/lib/catalog";
import { money } from "@/lib/sellers-copy";

const PAGE = 12;

/** Generador de enlaces por producto: lista con foto, buscador y botones para copiar o enviar por WhatsApp. */
export function ProductLinks({ link }: { link: string }) {
  const { products } = useCatalog();
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const available = useMemo(() => products.filter((p) => p.stock > 0), [products]);
  const shown = useMemo(() => (query.trim() ? searchProducts(available, query, 40) : available), [available, query]);

  const productLink = (product: Product) => `${link}?p=${encodeURIComponent(product.slug)}`;

  const copy = async (product: Product) => {
    const ok = await copyText(productLink(product));
    if (!ok) {
      toast.error("No pudimos copiarlo. Inténtalo de nuevo.");
      return;
    }
    setCopiedSlug(product.slug);
    toast.success("Enlace copiado");
    window.setTimeout(() => setCopiedSlug((s) => (s === product.slug ? null : s)), 2200);
  };

  const send = async (product: Product) => {
    const message = `¡Hola! Mira esta joya de Caro Sáez: ${product.name}. ${productLink(product)}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: message });
        return;
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
      }
    }
    await copyText(message);
    toast.success("Copiamos tu mensaje. Pégalo en WhatsApp.");
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  const list = shown.slice(0, visible);

  return (
    <div>
      <BigField label="Busca una joya" htmlFor="buscar-joya">
        <div className="relative">
          <Search aria-hidden strokeWidth={1.4} className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-bronze" />
          <BigInput
            id="buscar-joya"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Ej: aros, collar, perla…"
            className="pl-12"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisible(PAGE);
            }}
          />
        </div>
      </BigField>

      <p className="mt-4 text-[1rem] text-ink/75" aria-live="polite">
        {shown.length === 0 ? "No encontramos joyas con ese nombre. Prueba con otra palabra." : `${shown.length} ${shown.length === 1 ? "joya" : "joyas"}`}
      </p>

      <ul className="mt-3 space-y-4">
        {list.map((product, index) => {
          const copied = copiedSlug === product.slug;
          return (
            <li key={product.slug} className="rounded-[3px] border border-line bg-ivory/80 p-4">
              <div className="flex gap-4">
                <div className="relative size-24 shrink-0 overflow-hidden rounded-[2px] bg-sand sm:size-28">
                  <Image src={product.images[0]} alt={`${product.name}, ${getMaterial(product.material)?.name ?? ""}`} fill sizes="112px" className="object-cover" priority={index < 3} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-serif text-[1.25rem] leading-snug text-ink">{product.name}</h3>
                  <p className="mt-1 text-[1rem] leading-snug text-ink/75">{getMaterial(product.material)?.name}</p>
                  <p className="mt-1.5 text-[1.125rem] font-semibold text-ink tabular-nums lining-nums">{money(product.price)}</p>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <BigButton variant="whatsapp" className="min-h-[3.25rem]" onClick={() => void send(product)} aria-label={`Enviar ${product.name} por WhatsApp`}>
                  <WhatsAppIcon aria-hidden /> Enviar por WhatsApp
                </BigButton>
                <BigButton variant="outline" className="min-h-[3.25rem]" onClick={() => void copy(product)} aria-label={`Copiar enlace de ${product.name}`} aria-live="polite">
                  {copied ? <Check aria-hidden strokeWidth={1.6} /> : <Copy aria-hidden strokeWidth={1.4} />}
                  {copied ? "¡Copiado!" : "Copiar enlace"}
                </BigButton>
              </div>
            </li>
          );
        })}
      </ul>

      {shown.length > visible && (
        <BigButton variant="outline" className="mt-5" onClick={() => setVisible((v) => v + PAGE)}>
          Mostrar más joyas
        </BigButton>
      )}
    </div>
  );
}
