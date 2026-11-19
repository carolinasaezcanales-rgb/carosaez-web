/**
 * Luma: arma el pedido a Gemini (texto + visión), valida la respuesta con zod y la contrasta con el
 * catálogo real. La foto solo vive en memoria durante la llamada; nunca se guarda ni se registra.
 */
import type { Product } from "@/lib/catalog";
import { serverEnv } from "@/server/env";
import { getLumaCatalog, type LumaItem } from "./catalog";
import {
  SYSTEM_PROMPT,
  budgetRanges,
  buildUserText,
  geminiResponseSchema,
  lumaOutputSchema,
  type LumaOutput,
  type LumaRequest,
} from "./prompt";

export const LUMA_MODEL = "gemini-flash-latest";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 45_000;

export type LumaImage = { mimeType: "image/jpeg" | "image/png" | "image/webp"; data: Buffer };

export type LumaRecommendation = { slug: string; motivo: string; comoUsarla: string };
export type LumaResult = { perfil: string; recomendaciones: LumaRecommendation[]; consejo: string };

export type LumaErrorCode = "sin_clave" | "cuota_agotada" | "ocupada" | "foto_no_valida" | "sin_catalogo" | "fallo";

/** Error con mensaje apto para mostrar a la persona (nunca incluye detalles del proveedor). */
export class LumaError extends Error {
  constructor(
    readonly code: LumaErrorCode,
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<LumaErrorCode, string> = {
  sin_clave: "Luma está descansando un momento. Vuelve a intentarlo más tarde o escríbenos por WhatsApp y te asesoramos.",
  cuota_agotada: "Luma está descansando un momento. Vuelve a intentarlo más tarde o escríbenos por WhatsApp y te asesoramos.",
  ocupada: "Luma tiene muchas consultas en este momento. Inténtalo de nuevo en un minuto.",
  foto_no_valida: "No pudimos leer esa foto. Prueba con otra o sigue sin foto: Luma también te asesora solo con tu descripción.",
  sin_catalogo: "Luma no encontró joyas disponibles ahora. Vuelve a intentarlo en un rato.",
  fallo: "Luma no pudo responder esta vez. Inténtalo de nuevo en un momento.",
};
const lumaError = (code: LumaErrorCode, status: number) => new LumaError(code, status, MESSAGES[code]);

type GeminiResponse = {
  error?: { code?: number; message?: string; status?: string };
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

async function callGemini(userText: string, image: LumaImage | undefined): Promise<unknown> {
  const key = serverEnv.gemini.apiKey;
  if (!key) throw lumaError("sin_clave", 503);

  const parts: Record<string, unknown>[] = [{ text: userText }];
  if (image) parts.push({ inline_data: { mime_type: image.mimeType, data: image.data.toString("base64") } });

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 4096,
      responseMimeType: "application/json",
      responseSchema: geminiResponseSchema,
    },
  };

  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${LUMA_MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw lumaError("ocupada", 504);
  }
  const json = (await res.json().catch(() => ({}))) as GeminiResponse;

  if (!res.ok || json.error) {
    const status = res.status;
    // Solo el código HTTP: ni el mensaje del proveedor ni la clave salen de aquí.
    console.error(`[luma] gemini http ${status}`);
    if (status === 402 || status === 403) throw lumaError("cuota_agotada", 503);
    if (status === 429) throw lumaError("ocupada", 503);
    if (status === 400 && image) throw lumaError("foto_no_valida", 422);
    throw lumaError("fallo", 502);
  }
  if (json.promptFeedback?.blockReason) {
    console.error(`[luma] gemini bloqueado: ${json.promptFeedback.blockReason}`);
    throw lumaError(image ? "foto_no_valida" : "fallo", image ? 422 : 502);
  }
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text.trim()) {
    console.error(`[luma] gemini sin texto (${json.candidates?.[0]?.finishReason ?? "?"})`);
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseOutput(raw: unknown): LumaOutput | null {
  const parsed = lumaOutputSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Orden de respaldo: destacadas y más vendidas primero, con un empujón por categorías mencionadas. */
function rankFallback(products: Product[], request: LumaRequest): Product[] {
  const text = `${request.busca} ${request.ocasion}`.toLowerCase();
  const wants = (words: RegExp) => words.test(text);
  const score = (p: Product) => {
    let s = (p.featured ? 3 : 0) + (p.badges.includes("mas-vendido") ? 3 : 0) + p.rating;
    if (p.category === "aros" && wants(/\baros?\b|\bargollas?\b/)) s += 6;
    if (p.category === "collares" && wants(/collar|cadena|colgante|medalla/)) s += 6;
    if (p.category === "pulseras" && wants(/pulsera/)) s += 6;
    if (p.category === "anillos" && wants(/anillo/)) s += 6;
    if (p.category === "sets" && wants(/\bset\b|\bkit\b|regalo/)) s += 4;
    if (request.estilo === "delicado" && p.price <= 20_000) s += 1;
    if (request.estilo === "llamativo" && p.price >= 20_000) s += 1;
    return s;
  };
  return [...products].sort((a, b) => score(b) - score(a));
}

const USE_TIPS: Record<string, string> = {
  aros: "Combínalos con un look sencillo para que se luzcan, de día o de noche.",
  collares: "Úsalo solo o en capas con otra cadena fina para un toque personal.",
  pulseras: "Úsala sola o junto a otras pulseras finas para un look delicado.",
  anillos: "Úsalo solo o apilado con otros anillos finos.",
  sets: "Úsalos juntos para un look completo, o por separado según el día.",
};

function fallbackPick(product: Product): LumaRecommendation {
  return {
    slug: product.slug,
    motivo: `${product.tagline.replace(/[.\s]+$/, "")}. Encaja con tu presupuesto y con lo que me cuentas.`,
    comoUsarla: USE_TIPS[product.category] ?? "Úsala a diario o guárdala para una ocasión especial.",
  };
}

export type RecommendInput = { request: LumaRequest; image?: LumaImage };

/** Devuelve recomendaciones validadas contra el catálogo real. Lanza `LumaError` con mensaje amable. */
export async function recommend({ request, image }: RecommendInput): Promise<LumaResult> {
  if (!serverEnv.gemini.apiKey) throw lumaError("sin_clave", 503);
  const catalog = await getLumaCatalog();
  if (catalog.items.length === 0) throw lumaError("sin_catalogo", 503);

  // Presupuesto: el modelo solo ve piezas dentro del máximo. Si casi nada cabe, se muestra todo y se avisa.
  const { max } = budgetRanges[request.presupuesto];
  const inBudget = catalog.items.filter((i) => i.precio <= max);
  const budgetRelaxed = inBudget.length < 2;
  const visible: LumaItem[] = budgetRelaxed ? catalog.items : inBudget;
  const allowed = new Map(visible.map((i) => [i.slug, i]));

  const userText = buildUserText({ request, items: visible, hasPhoto: Boolean(image), budgetRelaxed });

  const pickValid = (output: LumaOutput | null) => {
    const seen = new Set<string>();
    const out: LumaRecommendation[] = [];
    for (const rec of output?.recomendaciones ?? []) {
      if (!allowed.has(rec.slug) || seen.has(rec.slug)) continue;
      seen.add(rec.slug);
      out.push({ slug: rec.slug, motivo: rec.motivo, comoUsarla: rec.comoUsarla });
      if (out.length === 4) break;
    }
    return out;
  };

  let output = parseOutput(await callGemini(userText, image));
  let valid = pickValid(output);
  if (valid.length < 2) {
    output = parseOutput(await callGemini(userText, image)) ?? output;
    valid = pickValid(output);
  }

  // Completa hasta 3 con las mejor rankeadas que cumplan el presupuesto.
  if (valid.length < 3) {
    const have = new Set(valid.map((v) => v.slug));
    const pool = rankFallback(
      visible.map((i) => catalog.products.get(i.slug)).filter((p): p is Product => Boolean(p) && !have.has(p!.slug)),
      request,
    );
    for (const product of pool) {
      if (valid.length >= 3) break;
      valid.push(fallbackPick(product));
    }
  }
  if (valid.length === 0) throw lumaError("fallo", 502);

  return {
    perfil: output?.perfil ?? "Cuéntame un poco más y afinamos juntas. Mientras tanto, estas piezas encajan con lo que buscas.",
    recomendaciones: valid,
    consejo:
      output?.consejo ??
      "Si tienes dudas entre dos piezas, escríbenos por WhatsApp y te ayudamos a decidir.",
  };
}
