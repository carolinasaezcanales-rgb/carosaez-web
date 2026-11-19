/** Separa "Av. Providencia 1234, depto 52" en calle, número y complemento (los transportistas los piden por separado). */
export function splitStreet(address: string, apartment?: string): { street: string; number: string; supplement: string } {
  const clean = address.replace(/\s+/g, " ").trim();
  const match = clean.match(/^(.*?)[\s,]+(?:n[°ºo.]*\s*)?(\d+[a-zA-Z]?)\b[\s,]*(.*)$/i);
  const supplement = [match?.[3], apartment].filter(Boolean).join(" ").trim();
  if (!match || !match[1]) return { street: clean.slice(0, 47), number: "0", supplement: supplement.slice(0, 47) };
  return { street: match[1].trim().slice(0, 47), number: match[2], supplement: supplement.slice(0, 47) };
}

/** Máximo de caracteres que Chilexpress acepta entre calle, número y complemento (suma de los tres). */
export const MAX_ADDRESS_CHARS = 47;

/**
 * Ajusta calle + número + complemento a 47 caracteres en total (el número nunca se corta; el complemento se acorta
 * primero y luego la calle). `splitStreet` ya entrega cada pieza por separado; esta función respeta el tope conjunto.
 */
export function fitAddress(parts: { street: string; number: string; supplement: string }): { street: string; number: string; supplement: string } {
  const number = parts.number.slice(0, 10);
  let supplement = parts.supplement.trim();
  let street = parts.street.trim();
  const budget = MAX_ADDRESS_CHARS - number.length;
  if (street.length + supplement.length > budget) {
    supplement = supplement.slice(0, Math.min(supplement.length, Math.max(0, budget - Math.min(street.length, budget - 12))));
    street = street.slice(0, Math.max(1, budget - supplement.length));
  }
  return { street: street.trim(), number, supplement: supplement.trim() };
}
