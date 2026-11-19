/**
 * Identificadores de producto: SKU propio y EAN-13 (GTIN-13) con dígito verificador real. Isomórfico, sin dependencias.
 *
 * - SKU: `CS-<CAT>-<NNNN>` (ej. CS-COL-0001); las variantes (tallas/largos) añaden `-<VALOR>` (CS-ANI-0003-16).
 * - EAN-13: <prefijo de empresa GS1><referencia del artículo><dígito verificador>. Con prefijo GS1 Chile (780…) los
 *   códigos sirven en Falabella, Paris, etc. Mientras no exista, se usa el rango 200–299, que GS1 reserva para
 *   uso interno: tiene formato y dígito válidos, pero NO sirve para publicar en marketplaces.
 * - El código del fabricante (`supplierCode`) es privado: nunca debe llegar a la tienda pública.
 */

/** Rango de circulación restringida de GS1 (uso interno de la tienda). */
export const INTERNAL_EAN_PREFIX = "200";

const CATEGORY_CODES: Record<string, string> = { aros: "ARO", collares: "COL", pulseras: "PUL", anillos: "ANI", sets: "SET" };

export function categoryCode(category: string) {
  return CATEGORY_CODES[category] ?? (category.normalize("NFD").replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase().padEnd(3, "X") || "GEN");
}

/** Dígito verificador GS1 de los primeros 12 dígitos (pesos 1 y 3 alternados desde la izquierda). */
export function ean13CheckDigit(first12: string): number {
  if (!/^\d{12}$/.test(first12)) throw new Error("Se necesitan 12 dígitos");
  const sum = [...first12].reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}

/** Prefijo GS1 válido para componer EAN: solo dígitos, entre 3 y 10 (deja al menos 2 para el artículo). */
export function isValidGs1Prefix(prefix: string) {
  return /^\d{3,10}$/.test(prefix);
}

export function buildEan13(prefix: string, serial: number): string {
  if (!isValidGs1Prefix(prefix)) throw new Error("Prefijo GS1 inválido");
  const width = 12 - prefix.length;
  const item = String(serial).padStart(width, "0");
  if (item.length > width) throw new Error("Se agotó la numeración del prefijo GS1");
  const first12 = `${prefix}${item}`;
  return `${first12}${ean13CheckDigit(first12)}`;
}

/** Número de artículo de un EAN que usa el prefijo dado (null si es de otro prefijo o inválido). */
export function eanSerial(ean: string, prefix: string): number | null {
  if (!isValidEan13(ean) || !ean.startsWith(prefix)) return null;
  return Number(ean.slice(prefix.length, 12));
}

/** Los EAN que empiezan por 2 son de uso interno y no sirven en marketplaces. */
export const isInternalEan = (ean: string) => /^2\d{12}$/.test(ean);

export const normalizeSkuPart = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 12);

export const SKU_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,38}[A-Z0-9]$/;

export type CodedProduct = {
  slug: string;
  category: string;
  sku?: string;
  ean?: string;
  option?: { name: string; values: string[] } | null;
  variantCodes?: Record<string, { sku: string; ean: string }>;
};

/** Todos los SKU y EAN ya usados por otros productos (incluye variantes). */
function used(others: CodedProduct[]) {
  const skus = new Set<string>();
  const eans = new Set<string>();
  for (const p of others) {
    if (p.sku) skus.add(p.sku);
    if (p.ean) eans.add(p.ean);
    for (const v of Object.values(p.variantCodes ?? {})) {
      skus.add(v.sku);
      eans.add(v.ean);
    }
  }
  return { skus, eans };
}

/**
 * Completa SKU/EAN/variantes de un producto sin tocar lo que ya tiene. `others` = el resto del catálogo
 * (para no repetir ni reutilizar números). Sin opciones lleva un EAN propio; con opciones, uno por cada valor.
 */
export function assignCodes(product: CodedProduct, others: CodedProduct[], gs1Prefix?: string) {
  const prefix = gs1Prefix && isValidGs1Prefix(gs1Prefix) ? gs1Prefix : INTERNAL_EAN_PREFIX;
  const { skus, eans } = used(others);
  const cat = categoryCode(product.category);

  let sku = product.sku?.trim();
  if (!sku) {
    const re = new RegExp(`^CS-${cat}-(\\d+)`);
    let max = 0;
    for (const s of skus) max = Math.max(max, Number(re.exec(s)?.[1] ?? 0));
    sku = `CS-${cat}-${String(max + 1).padStart(4, "0")}`;
  }

  let maxSerial = 0;
  for (const e of [...eans, product.ean ?? "", ...Object.values(product.variantCodes ?? {}).map((v) => v.ean)]) {
    maxSerial = Math.max(maxSerial, eanSerial(e, prefix) ?? 0);
  }
  const nextEan = () => buildEan13(prefix, ++maxSerial);

  const result: { sku: string; ean?: string; variantCodes?: Record<string, { sku: string; ean: string }> } = { sku };
  if (product.option && product.option.values.length) {
    const variantCodes: Record<string, { sku: string; ean: string }> = {};
    for (const value of product.option.values) {
      const prev = product.variantCodes?.[value];
      variantCodes[value] = prev ?? { sku: `${sku}-${normalizeSkuPart(value) || "V"}`, ean: nextEan() };
    }
    result.variantCodes = variantCodes;
  } else {
    result.ean = product.ean?.trim() || nextEan();
  }
  return result;
}

/* ——— Código de barras EAN-13 (SVG) ——— */
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** Módulos (1 = barra) del símbolo EAN-13 completo: 95 módulos. */
export function ean13Modules(code: string): string {
  if (!isValidEan13(code)) throw new Error("EAN-13 inválido");
  const parity = PARITY[Number(code[0])];
  let bits = "101";
  for (let i = 0; i < 6; i++) bits += (parity[i] === "L" ? L : G)[Number(code[i + 1])];
  bits += "01010";
  for (let i = 7; i < 13; i++) bits += R[Number(code[i])];
  return `${bits}101`;
}
