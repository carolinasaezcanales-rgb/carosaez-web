import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/;

export const inlineLinkStyles =
  "text-ink underline decoration-gold/70 decoration-1 underline-offset-[5px] transition-colors duration-300 hover:text-bronze hover:decoration-bronze";

/** Convierte `[texto](/ruta)` en enlaces; el resto del texto queda intacto. */
export function RichText({ text, linkClassName }: { text: string; linkClassName?: string }) {
  // split con grupos de captura: [texto, etiqueta, ruta, texto, etiqueta, ruta, …]
  const parts = text.split(new RegExp(LINK.source, "g"));
  const nodes: ReactNode[] = [];

  for (let index = 0; index < parts.length; index += 3) {
    const before = parts[index];
    const label = parts[index + 1];
    const href = parts[index + 2];
    if (before) nodes.push(<Fragment key={`t-${index}`}>{before}</Fragment>);
    if (label && href) {
      const className = cn(inlineLinkStyles, linkClassName);
      nodes.push(
        href.startsWith("/") ? (
          <Link key={`l-${index}`} href={href} className={className}>
            {label}
          </Link>
        ) : (
          <a key={`l-${index}`} href={href} className={className} target="_blank" rel="noreferrer">
            {label}
          </a>
        ),
      );
    }
  }

  return <>{nodes}</>;
}
