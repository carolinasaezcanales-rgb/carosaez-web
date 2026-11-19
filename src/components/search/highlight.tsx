import { Fragment } from "react";
import { cn, normalize } from "@/lib/utils";

type Segment = { text: string; match: boolean };

/** Pliega un carácter igual que `normalize()` (minúsculas, sin tildes), sin recortar espacios. */
function fold(char: string) {
  return char.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

/**
 * Divide `text` en tramos marcando las coincidencias con los términos de `query`.
 * La comparación ignora mayúsculas y tildes ("corazon" resalta "Corazón").
 */
export function matchSegments(text: string, query: string): Segment[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [{ text, match: false }];

  const chars = Array.from(text);
  let folded = "";
  // Índice del texto plegado → índice del carácter original.
  const origin: number[] = [];
  chars.forEach((char, index) => {
    for (const part of fold(char)) {
      folded += part;
      origin.push(index);
    }
  });

  const marked = chars.map(() => false);
  for (const term of terms) {
    let from = folded.indexOf(term);
    while (from !== -1) {
      for (let offset = 0; offset < term.length; offset++) marked[origin[from + offset]] = true;
      from = folded.indexOf(term, from + term.length);
    }
  }

  const segments: Segment[] = [];
  chars.forEach((char, index) => {
    const last = segments.at(-1);
    if (last && last.match === marked[index]) last.text += char;
    else segments.push({ text: char, match: marked[index] });
  });
  return segments;
}

/** Texto con las coincidencias de búsqueda subrayadas en dorado suave. */
export function Highlight({ text, query, className }: { text: string; query: string; className?: string }) {
  return matchSegments(text, query).map((segment, index) =>
    segment.match ? (
      <mark
        key={index}
        className={cn(
          "bg-transparent bg-[linear-gradient(to_top,var(--color-gold-light)_34%,transparent_34%)] text-inherit",
          className,
        )}
      >
        {segment.text}
      </mark>
    ) : (
      <Fragment key={index}>{segment.text}</Fragment>
    ),
  );
}
