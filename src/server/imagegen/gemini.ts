/**
 * Cliente mínimo de Google Gemini para generar imágenes (REST, sin dependencias).
 * Solo servidor / scripts. La clave nunca se registra ni se devuelve en errores.
 */
import { serverEnv } from "@/server/env";

export type AspectRatio = "1:1" | "4:5" | "5:4" | "3:4" | "4:3" | "2:3" | "3:2" | "9:16" | "16:9" | "21:9";
export type ImageSize = "1K" | "2K" | "4K";

export type ReferenceImage = { mimeType: "image/jpeg" | "image/png" | "image/webp"; data: Buffer };

export type GenerateImageInput = {
  prompt: string;
  /** Fotos reales del producto / imágenes de estilo aprobadas: anclan la fidelidad. */
  references?: ReferenceImage[];
  aspectRatio?: AspectRatio;
  /** Solo los modelos "3" lo soportan; los demás lo ignoran. */
  imageSize?: ImageSize;
  model?: string;
  /** Orden de respaldo si el modelo principal no está disponible o falla. */
  fallbackModels?: string[];
  signal?: AbortSignal;
};

export type GeneratedImage = { data: Buffer; mimeType: string; model: string; notes: string };

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_FALLBACKS = ["nano-banana-pro-preview", "gemini-3.1-flash-image", "gemini-2.5-flash-image"];

type Part = { text?: string; inlineData?: { mimeType: string; data: string }; inline_data?: { mime_type: string; data: string } };

async function callModel(model: string, input: GenerateImageInput): Promise<GeneratedImage> {
  const key = serverEnv.gemini.apiKey;
  if (!key) throw new Error("Falta GEMINI_API_KEY (en .env.local o SSM /carosaez/prod/GEMINI_API_KEY).");
  const parts: Record<string, unknown>[] = [{ text: input.prompt }];
  for (const ref of input.references ?? []) {
    parts.push({ inline_data: { mime_type: ref.mimeType, data: ref.data.toString("base64") } });
  }
  const supportsSize = /gemini-3|nano-banana-pro/.test(model);
  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: ["TEXT", "IMAGE"],
      imageConfig: {
        ...(input.aspectRatio ? { aspectRatio: input.aspectRatio } : {}),
        ...(supportsSize && input.imageSize ? { imageSize: input.imageSize } : {}),
      },
    },
  };
  const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: input.signal ?? AbortSignal.timeout(180_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: { code?: number; message?: string };
    candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  if (!res.ok || json.error) {
    const message = (json.error?.message ?? `HTTP ${res.status}`).replaceAll(key, "***").slice(0, 300);
    throw new Error(`${model}: ${message}`);
  }
  const candidate = json.candidates?.[0];
  const out = candidate?.content?.parts ?? [];
  const img = out.find((p) => p.inlineData ?? p.inline_data);
  const raw = img?.inlineData?.data ?? img?.inline_data?.data;
  if (!raw) {
    const why = json.promptFeedback?.blockReason ?? candidate?.finishReason ?? "sin imagen en la respuesta";
    const text = out.map((p) => p.text).filter(Boolean).join(" ").slice(0, 200);
    throw new Error(`${model}: no devolvió imagen (${why})${text ? ` — ${text}` : ""}`);
  }
  return {
    data: Buffer.from(raw, "base64"),
    mimeType: img?.inlineData?.mimeType ?? img?.inline_data?.mime_type ?? "image/png",
    model,
    notes: out.map((p) => p.text).filter(Boolean).join(" ").slice(0, 400),
  };
}

/** Genera una imagen; si el modelo principal falla prueba los de respaldo (en orden). */
export async function generateImage(input: GenerateImageInput): Promise<GeneratedImage> {
  const models = [input.model ?? serverEnv.gemini.imageModel, ...(input.fallbackModels ?? DEFAULT_FALLBACKS)];
  const errors: string[] = [];
  for (const model of [...new Set(models)]) {
    try {
      return await callModel(model, input);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(`No se pudo generar la imagen:\n- ${errors.join("\n- ")}`);
}
