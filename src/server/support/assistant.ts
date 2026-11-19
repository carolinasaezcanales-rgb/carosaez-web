/**
 * Asistente del centro de ayuda (Gemini): responde con la base de conocimiento y decide cuándo derivar a una persona.
 * También redacta borradores de respuesta para el equipo. Tope diario en carosaez-counters; nunca registra el texto.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { getStoreSettings } from "@/lib/data";
import { ticketTopics } from "@/lib/support";
import { ddb, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { buildKnowledge } from "./knowledge";
import type { TicketThread } from "./types";

const MODEL = "gemini-flash-latest";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 30_000;
export const HELP_LIMITS = { day: 600 } as const;

export type HelpTurn = { role: "clienta" | "luma"; text: string };
export type HelpAnswer = { answer: string; escalate: boolean; lookupOrder: boolean; faqIds: string[] };
export type HelpErrorCode = "sin_clave" | "cuota" | "ocupada" | "fallo";

export class HelpError extends Error {
  constructor(
    readonly code: HelpErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const FRIENDLY: Record<HelpErrorCode, string> = {
  sin_clave: "Luma está descansando. Escríbenos tu consulta y Caro te responde dentro de 24 horas hábiles.",
  cuota: "Luma atendió muchas consultas hoy. Escríbenos tu consulta y Caro te responde dentro de 24 horas hábiles.",
  ocupada: "Luma está ocupada en este momento. Inténtalo de nuevo en un minuto o escríbenos directamente.",
  fallo: "Luma no pudo responder esta vez. Inténtalo de nuevo o escríbenos directamente.",
};
const fail = (code: HelpErrorCode) => new HelpError(code, FRIENDLY[code]);

const SUPPORT_PROMPT = `Eres Luma, la asistente del centro de ayuda de Caro Sáez Joyas (joyería chilena). Atiendes a clientas y clientes por chat dentro de la tienda en línea.

TONO
- Español de Chile, tuteo, cálido, directo y breve: máximo 90 palabras, frases cortas. Sin emojis ni exclamaciones repetidas.
- Habla como una persona del equipo que sabe de joyas, no como un manual.

REGLAS
1. Responde SOLO con el CONOCIMIENTO que viene más abajo. Precios, plazos y condiciones se dicen exactamente como están ahí. Nunca inventes datos, descuentos ni excepciones.
2. Si la respuesta no está en el conocimiento, dilo con honestidad en una frase y ofrece que Caro responda personalmente (escalate = true).
3. Preguntas sobre un pedido concreto (dónde va, cuándo llega, seguimiento, si ya se despachó): no tienes acceso a pedidos. Indica que puede verlo al instante en "Mi pedido" con su número de pedido y correo, y marca lookupOrder = true.
4. Reclamos, joyas que llegaron con defecto o dañadas, errores en el pedido, cambios, devoluciones, boletas, pedidos corporativos o cuando la persona pide hablar con alguien: responde con empatía en una o dos frases, explica lo esencial si está en el conocimiento y marca escalate = true para que Caro lo tome.
5. Puedes mencionar páginas del sitio con su ruta relativa (por ejemplo /envios-y-cambios) como texto plano.
6. faqIds: ids (entre corchetes en el conocimiento) de las preguntas frecuentes que usaste, máximo 3; vacío si ninguna.`;

const ANSWER_SCHEMA = {
  type: "OBJECT",
  properties: {
    answer: { type: "STRING" },
    escalate: { type: "BOOLEAN" },
    lookupOrder: { type: "BOOLEAN" },
    faqIds: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["answer", "escalate", "lookupOrder", "faqIds"],
  propertyOrdering: ["answer", "escalate", "lookupOrder", "faqIds"],
} as const;

const answerSchema = z.object({
  answer: z.string().trim().min(1).max(1200),
  escalate: z.boolean(),
  lookupOrder: z.boolean(),
  faqIds: z.array(z.string().max(80)).max(5).default([]),
});

const DRAFT_SCHEMA = { type: "OBJECT", properties: { reply: { type: "STRING" } }, required: ["reply"] } as const;

type GeminiResponse = {
  error?: { code?: number; message?: string };
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

async function gemini(system: string, contents: unknown[], schema: unknown, maxOutputTokens: number): Promise<unknown> {
  const key = serverEnv.gemini.apiKey;
  if (!key) throw fail("sin_clave");
  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: 0.35, maxOutputTokens, responseMimeType: "application/json", responseSchema: schema },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw fail("ocupada");
  }
  const json = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok || json.error) {
    // Solo el código HTTP: ni el mensaje del proveedor ni la clave salen de aquí.
    console.error(`[ayuda] gemini http ${res.status}`);
    if (res.status === 402 || res.status === 403) throw fail("cuota");
    if (res.status === 429) throw fail("ocupada");
    throw fail("fallo");
  }
  if (json.promptFeedback?.blockReason) throw fail("fallo");
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  try {
    return JSON.parse(text);
  } catch {
    throw fail("fallo");
  }
}

/* ——— tope diario (misma técnica que Luma) ——— */
function bucket(now = new Date()) {
  return { day: now.toISOString().slice(0, 10).replaceAll("-", ""), expiresAt: Math.floor(now.getTime() / 1000) + 3 * 86400 };
}
async function bump(name: string, expiresAt: number, delta: 1 | -1, max?: number) {
  await ddb().send(
    new UpdateCommand({
      TableName: table("counters"),
      Key: { name },
      UpdateExpression: "SET expiresAt = :exp ADD #n :d",
      ExpressionAttributeNames: { "#n": "value" },
      ExpressionAttributeValues: { ":d": delta, ":exp": expiresAt, ...(max ? { ":max": max } : {}) },
      ...(max ? { ConditionExpression: "attribute_not_exists(#n) OR #n < :max" } : {}),
    }),
  );
}
async function reserve(): Promise<() => Promise<void>> {
  const b = bucket();
  const name = `ayuda#d#${b.day}`;
  try {
    await bump(name, b.expiresAt, 1, HELP_LIMITS.day);
  } catch (error) {
    if ((error as { name?: string })?.name === "ConditionalCheckFailedException") throw fail("cuota");
    throw error;
  }
  return () => bump(name, b.expiresAt, -1).catch(() => {});
}

async function knowledge() {
  const settings = await getStoreSettings();
  return buildKnowledge(settings);
}

/** Respuesta del chat del centro de ayuda. Lanza HelpError con mensaje apto para mostrar. */
export async function answerHelp(input: { question: string; history: HelpTurn[] }): Promise<HelpAnswer> {
  if (!serverEnv.gemini.apiKey) throw fail("sin_clave");
  const system = `${SUPPORT_PROMPT}\n\n# CONOCIMIENTO (única fuente de verdad)\n\n${await knowledge()}`;
  const contents = [
    ...input.history.slice(-10).map((turn) => ({ role: turn.role === "clienta" ? "user" : "model", parts: [{ text: turn.text }] })),
    { role: "user", parts: [{ text: input.question }] },
  ];
  const release = await reserve();
  try {
    const parsed = answerSchema.safeParse(await gemini(system, contents, ANSWER_SCHEMA, 700));
    if (!parsed.success) throw fail("fallo");
    return parsed.data;
  } catch (error) {
    await release();
    throw error;
  }
}

const DRAFT_PROMPT = `Eres Caro, de Caro Sáez Joyas, y respondes personalmente a una clienta en el centro de ayuda de la tienda. Escribe la respuesta lista para enviar.

- Español de Chile, tuteo, cálida, clara y concreta. Entre 50 y 140 palabras. Sin emojis.
- Saluda por el nombre, responde a lo que preguntó y cierra con una frase amable firmada "Caro".
- Usa SOLO el CONOCIMIENTO y los DATOS DEL PEDIDO entregados. Si falta un dato para resolver, pídelo con precisión en vez de inventarlo.
- Si corresponde un cambio, devolución o garantía, explica los pasos concretos según la política.
- No prometas descuentos ni excepciones que no estén en el conocimiento.`;

/** Borrador de respuesta para el equipo: hilo completo + datos del pedido (texto ya preparado por quien llama). */
export async function draftAgentReply(thread: TicketThread, orderFacts: string): Promise<string> {
  if (!serverEnv.gemini.apiKey) throw fail("sin_clave");
  const { ticket, messages } = thread;
  const transcript = messages
    .filter((m) => !m.internal)
    .map((m) => `${m.author === "clienta" ? `Clienta (${ticket.customerName})` : m.author === "tienda" ? "Caro" : m.author === "luma" ? "Luma (asistente)" : "Sistema"}: ${m.body}`)
    .join("\n\n");
  const system = `${DRAFT_PROMPT}\n\n# CONOCIMIENTO\n\n${await knowledge()}\n\n# DATOS DEL PEDIDO\n${orderFacts || "Sin pedido asociado o sin datos."}`;
  const user = `Ticket ${ticket.number} · Tema: ${ticketTopics[ticket.topic]}${ticket.orderNumber ? ` · Pedido ${ticket.orderNumber}` : ""}\n\nHILO:\n${transcript}\n\nEscribe la próxima respuesta de Caro.`;
  const release = await reserve();
  try {
    const out = (await gemini(system, [{ role: "user", parts: [{ text: user }] }], DRAFT_SCHEMA, 900)) as { reply?: unknown };
    const reply = typeof out?.reply === "string" ? out.reply.trim() : "";
    if (!reply) throw fail("fallo");
    return reply;
  } catch (error) {
    await release();
    throw error;
  }
}
