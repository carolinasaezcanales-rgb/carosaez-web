import { NextResponse } from "next/server";
import { hit } from "@/server/auth/rate-limit";
import { serverEnv } from "@/server/env";
import { checkImage, MAX_IMAGE_BYTES } from "@/server/luma/image";
import { lumaRequestSchema } from "@/server/luma/prompt";
import { LumaError, recommend, type LumaImage } from "@/server/luma/recommend";
import { countLumaSuccess, reserveLuma } from "@/server/luma/usage";
import { clientIp, hasValidOrigin } from "@/server/shipping/guard";

const HOUR = 3_600_000;
const DAY = 86_400_000;
const MAX_BODY_BYTES = MAX_IMAGE_BYTES * 1.4 + 64 * 1024;

const REST_MESSAGE = "Luma está descansando un momento. Vuelve a intentarlo más tarde o escríbenos por WhatsApp y te asesoramos.";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const fail = (code: string, message: string, status: number, headers?: Record<string, string>) =>
  json({ ok: false, code, error: message }, status, headers);

/** Lee el cuerpo (multipart o JSON con foto en base64) sin registrar nada de su contenido. */
async function readBody(req: Request): Promise<{ fields: Record<string, unknown>; photo?: Buffer } | null> {
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("multipart/form-data")) {
      const form = await req.formData();
      const fields: Record<string, unknown> = {};
      let photo: Buffer | undefined;
      for (const [key, value] of form.entries()) {
        if (typeof value === "string") fields[key] = value;
        else if (key === "foto" && value.size > 0) {
          if (value.size > MAX_IMAGE_BYTES) return { fields, photo: Buffer.alloc(MAX_IMAGE_BYTES + 1) };
          photo = Buffer.from(await value.arrayBuffer());
        }
      }
      return { fields, photo };
    }
    const data = (await req.json()) as Record<string, unknown>;
    const { foto, ...fields } = data;
    let photo: Buffer | undefined;
    if (typeof foto === "string" && foto) {
      const raw = foto.replace(/^data:[^;]+;base64,/, "");
      if (raw.length > MAX_IMAGE_BYTES * 1.4) return { fields, photo: Buffer.alloc(MAX_IMAGE_BYTES + 1) };
      photo = Buffer.from(raw, "base64");
    }
    return { fields, photo };
  } catch {
    return null;
  }
}

/**
 * POST /api/luma — multipart (campos + `foto`) o JSON (`foto` en base64).
 * Campos: destinatario, ocasion, presupuesto, estilo, busca, yaUsa, consentimiento.
 * La foto no se guarda ni se registra; solo se incrementan contadores anónimos.
 */
export async function POST(req: Request) {
  if (!hasValidOrigin(req)) return fail("origen", "Origen no permitido.", 403);
  if (!serverEnv.gemini.apiKey) return fail("descansando", REST_MESSAGE, 503);

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return fail("foto_pesada", "La foto pesa demasiado. Prueba con una más liviana o sigue sin foto.", 413);

  const body = await readBody(req);
  if (!body) return fail("datos", "No pudimos leer tu consulta. Inténtalo de nuevo.", 400);

  const consent = body.fields.consentimiento;
  const hasConsent = consent === true || consent === "true" || consent === "on" || consent === "1";

  const parsed = lumaRequestSchema.safeParse(body.fields);
  if (!parsed.success) {
    const tooShort = parsed.error.issues.some((i) => i.path[0] === "busca");
    return fail(
      "datos",
      tooShort
        ? "Cuéntame un poco más qué buscas (entre 20 y 800 caracteres)."
        : "Revisa los datos del formulario e inténtalo de nuevo.",
      400,
    );
  }

  let image: LumaImage | undefined;
  if (body.photo) {
    if (!hasConsent) return fail("consentimiento", "Necesitamos tu autorización para analizar la foto.", 400);
    const checked = checkImage(body.photo);
    if (!checked.ok) {
      const msg =
        checked.reason === "peso"
          ? "La foto pesa demasiado (máximo 5 MB). Prueba con una más liviana."
          : checked.reason === "tipo"
            ? "Usa una foto en formato JPG, PNG o WebP."
            : "La foto es muy grande. Redúcela e inténtalo de nuevo.";
      return fail("foto_no_valida", msg, 400);
    }
    image = { mimeType: checked.mimeType, data: checked.data };
  } else if (!hasConsent) {
    return fail("consentimiento", "Necesitamos tu autorización para continuar.", 400);
  }

  const ip = clientIp(req);
  const hourly = hit(`luma:h:${ip}`, 5, HOUR);
  const daily = hit(`luma:d:${ip}`, 20, DAY);
  if (!hourly.allowed || !daily.allowed) {
    const retry = Math.max(hourly.retryAfterSec, daily.retryAfterSec);
    return fail(
      "limite_ip",
      "Ya hiciste varias consultas con Luma. Vuelve a intentarlo más tarde o escríbenos por WhatsApp.",
      429,
      { "Retry-After": String(retry || 3600) },
    );
  }

  let reservation: Awaited<ReturnType<typeof reserveLuma>>;
  try {
    reservation = await reserveLuma();
  } catch {
    return fail("descansando", REST_MESSAGE, 503);
  }
  if (!reservation.ok) return fail("limite_dia", REST_MESSAGE, 503);

  try {
    const result = await recommend({ request: parsed.data, image });
    await countLumaSuccess(Boolean(image));
    return json({ ok: true, ...result });
  } catch (error) {
    await reservation.release();
    if (error instanceof LumaError) return fail(error.code, error.message, error.status);
    console.error("[luma] error inesperado");
    return fail("fallo", "Luma no pudo responder esta vez. Inténtalo de nuevo en un momento.", 500);
  }
}
