/** Clave comparable de un nombre geográfico: sin tildes, mayúsculas ni signos ("O'Higgins" → "ohiggins"). */
export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Texto en mayúsculas sin tildes (formato típico de las APIs de transportistas). */
export function upperAscii(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}
