import { z } from "zod";
import { sameOrigin } from "@/components/admin/catalog/server/media-keys";
import { getAdminSession } from "@/server/auth/admin";
import { friendlyGeminiError, generateProductImage, MAX_REFERENCES } from "@/server/imagegen/generate-product-image";

const bodySchema = z
  .object({
    productSlug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,80}$/, "Producto inválido."),
    shotId: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
    customPrompt: z.string().trim().max(400, "La instrucción admite hasta 400 caracteres.").optional(),
    aspectRatio: z.enum(["1:1", "4:5", "5:4", "3:4", "4:3", "2:3", "3:2", "9:16", "16:9", "21:9"]).optional(),
    imageSize: z.enum(["1K", "2K", "4K"]).default("2K"),
    /** El 4K cuesta bastante más: solo con confirmación explícita. */
    confirm4k: z.boolean().optional(),
    referenceKeys: z.array(z.string().max(300)).max(MAX_REFERENCES, `Máximo ${MAX_REFERENCES} fotos de referencia.`).default([]),
  })
  .refine((v) => v.shotId || v.customPrompt, { message: "Elige una toma o escribe una instrucción." })
  .refine((v) => v.imageSize !== "4K" || v.confirm4k === true, { message: "El tamaño 4K requiere confirmación explícita." });

/**
 * Genera UNA imagen de producto con IA y la guarda en la biblioteca de medios (no toca el producto).
 * Solo administradores · mismo origen · máx. 12 por hora y 40 por día · timeout 180 s.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Origen no permitido." }, { status: 403 });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "Tu sesión expiró. Vuelve a ingresar." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Solicitud inválida." }, { status: 400 });
  }
  const { confirm4k: _confirm, ...input } = parsed.data;
  void _confirm;

  try {
    const result = await generateProductImage({ ...input, actor: session.email });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const e = friendlyGeminiError(error);
    return Response.json({ error: e.message, code: e.code }, { status: e.status });
  }
}
