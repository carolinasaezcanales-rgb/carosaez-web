/**
 * Reglas puras de la verificación de direcciones (sin red): cómo se separa lo que escribió la clienta en calle y
 * número, y cómo se ordenan y se muestran las calles parecidas que devuelve el transportista.
 */
import { upperAscii } from "./normalize";

export type ParsedStreet = {
  street: string;
  number: string;
  /** Lo que venía después del número («depto 52», «esquina Bilbao»): no se verifica, pero no se pierde. */
  rest: string;
};

/** Palabras que abren el complemento de una dirección cuando vienen después del número. */
const SUPPLEMENT =
  "depto|dpto|dep|departamento|dp|casa|oficina|of|local|block|blk|torre|piso|bodega|interior|int|edificio|edif|condominio|cond|villa|poblacion|pobl|esquina|esq|entre|altura";
const AFTER_NUMBER = new RegExp(`^(.*?\\d+[a-z]?)(?:\\s*,\\s*|[\\s,]+(?=(?:${SUPPLEMENT})\\b))(.*)$`, "i");
const NUMBER = /\d+[a-z]?(?![a-z0-9])/gi;
const NUMBER_MARK = /(?:[\s,]+(?:n[°ºo.]{0,2}|#|nro\.?|n[uú]mero))?[\s,#]*$/i;

function splitAt(base: string, index: number, length: number, extra: string): ParsedStreet | null {
  const street = base.slice(0, index).replace(NUMBER_MARK, "").trim();
  // Una calle es más que un número suelto: «12» no es calle, «Pasaje 3» o «18 de Septiembre» sí.
  if (!/[a-zñáéíóúü]{2,}/i.test(street)) return null;
  const tail = base.slice(index + length).replace(/^[\s,]+/, "").trim();
  return { street, number: base.slice(index, index + length).toUpperCase(), rest: [tail, extra].filter(Boolean).join(", ") };
}

/**
 * Separa «Av. Providencia 1234, depto 52» en calle y número. Devuelve hasta dos lecturas, la más probable primero:
 * el ÚLTIMO número antes del complemento («Pasaje 3 123» → Pasaje 3, n.º 123; «5 de Abril 1234») y, si es otro, el
 * PRIMERO («Los Leones 1200 frente al 11 de Septiembre»). Sin número devuelve una lista vacía.
 */
export function parseStreetAddress(address: string): ParsedStreet[] {
  const clean = address.replace(/\s+/g, " ").trim();
  // El complemento se corta sin tildes para reconocer «población»; los índices coinciden porque el largo no cambia.
  const plain = clean.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const cut = plain.length === clean.length ? plain.match(AFTER_NUMBER) : clean.match(AFTER_NUMBER);
  const base = cut ? clean.slice(0, cut[1].length) : clean;
  const extra = cut ? clean.slice(clean.length - cut[2].length).trim() : "";

  const numbers = [...base.matchAll(NUMBER)];
  if (numbers.length === 0) return [];
  const last = numbers[numbers.length - 1];
  const first = numbers[0];
  const readings = [splitAt(base, last.index, last[0].length, extra)];
  if (first.index !== last.index) readings.push(splitAt(base, first.index, first[0].length, extra));

  const seen = new Set<string>();
  return readings.filter((reading): reading is ParsedStreet => {
    if (!reading) return false;
    const key = `${upperAscii(reading.street)}|${reading.number}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const ROAD_TYPE = /^(?:AVENIDA|AVDA|AVD|AV|CALLE|PASAJE|PSJE|PSJ|PJE|CAMINO|CALLEJON|PASEO|RUTA|CARRETERA)\s+(?=\S)/;

/** Nombre comparable de una calle: sin tildes, sin signos y sin el tipo de vía («Av. Providencia» → «PROVIDENCIA»). */
export function streetCore(name: string): string {
  return upperAscii(name).replace(/[^A-Z0-9Ñ ]/g, " ").replace(/\s+/g, " ").trim().replace(ROAD_TYPE, "");
}

function bigrams(value: string): Map<string, number> {
  const text = ` ${value} `;
  const grams = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i++) {
    const gram = text.slice(i, i + 2);
    grams.set(gram, (grams.get(gram) ?? 0) + 1);
  }
  return grams;
}

/** Parecido entre dos nombres de calle, de 0 a 1 (coeficiente de Dice sobre pares de letras). */
export function streetSimilarity(a: string, b: string): number {
  const left = streetCore(a);
  const right = streetCore(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const leftGrams = bigrams(left);
  const rightGrams = bigrams(right);
  let shared = 0;
  let total = 0;
  for (const [gram, count] of leftGrams) {
    shared += Math.min(count, rightGrams.get(gram) ?? 0);
    total += count;
  }
  for (const count of rightGrams.values()) total += count;
  return (2 * shared) / total;
}

const SMALL_WORDS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "EL", "Y", "AL", "A"]);

/** «AV. PEDRO DE VALDIVIA» → «Av. Pedro de Valdivia» (los transportistas escriben en mayúsculas). */
export function displayStreet(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word, index) => {
      const upper = word.toLocaleUpperCase("es");
      if (index > 0 && SMALL_WORDS.has(upper)) return upper.toLocaleLowerCase("es");
      // Mayúscula al inicio y después de apóstrofo o guion: «O'Higgins», «Llay-Llay».
      return upper.toLocaleLowerCase("es").replace(/(^|['’-])(\p{L})/gu, (_, mark: string, letter: string) => mark + letter.toLocaleUpperCase("es"));
    })
    .join(" ");
}

/** Mínimo de parecido para ofrecer una calle como «¿quisiste decir…?». */
export const SUGGESTION_MIN_SIMILARITY = 0.5;

/**
 * De las calles que devuelve el transportista, las que más se parecen a lo escrito: sin repetir la misma calle con
 * otro tipo de vía («AV. PROVIDENCIA», «AVENIDA PROVIDENCIA») y sin las que se parecen poco. La primera variante que
 * llega de cada calle es la que se conserva.
 */
export function rankStreets(typed: string, found: readonly string[], limit = 3): string[] {
  const best = new Map<string, { name: string; score: number; order: number }>();
  found.forEach((name, order) => {
    const core = streetCore(name);
    if (!core || best.has(core)) return;
    const score = streetSimilarity(typed, name);
    if (score >= SUGGESTION_MIN_SIMILARITY) best.set(core, { name, score, order });
  });
  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((entry) => entry.name);
}

/** «Av. Providencia 1234, depto 52»: la sugerencia conserva el número y el complemento que escribió la clienta. */
export function formatSuggestion(street: string, parsed: Pick<ParsedStreet, "number" | "rest">): string {
  return `${displayStreet(street)} ${parsed.number}${parsed.rest ? `, ${parsed.rest}` : ""}`;
}
