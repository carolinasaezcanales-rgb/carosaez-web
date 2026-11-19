/**
 * Nombre compartido (View Transitions) entre las imágenes de una colección:
 * panel del índice, tarjetas "Otras colecciones", tile editorial de /joyas y
 * el hero de /colecciones/[slug]. Nunca debe repetirse dentro de una misma página.
 */
export function collectionTransitionName(slug: string) {
  return `collection-${slug}`;
}

/** Primera oración de un texto, para bajadas breves. */
export function firstSentence(text: string) {
  const match = text.match(/^.*?[.!?](?=\s|$)/);
  return match ? match[0] : text;
}
