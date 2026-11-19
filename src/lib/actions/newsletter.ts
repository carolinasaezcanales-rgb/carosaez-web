"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { clientIp, hit } from "@/server/mail/limit";
import { sendMail } from "@/server/mail/send";
import { subscribeEmail } from "@/server/mail/subscribers-store";

export type NewsletterState = {
  status: "idle" | "success" | "error";
  message?: string;
};

const schema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Ingresa un correo válido." })).refine((v) => v.length <= 254, { error: "Ingresa un correo válido." }),
});

const SUCCESS = "¡Bienvenida a la comunidad! Usa el código BIENVENIDA10 en tu primera compra. Te escribimos con los detalles.";

export async function subscribeToNewsletter(
  _previous: NewsletterState,
  formData: FormData,
): Promise<NewsletterState> {
  // Campo trampa: las personas no lo ven ni lo completan.
  const trap = formData.get("company");
  if (typeof trap === "string" && trap.trim()) return { status: "success", message: SUCCESS };

  const parsed = schema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Ingresa un correo válido." };
  }

  const ip = clientIp(await headers());
  if (!hit(`newsletter:${ip}`, 5, 60 * 60 * 1000).ok) {
    return { status: "error", message: "Hiciste varios intentos seguidos. Prueba de nuevo en un rato." };
  }

  try {
    const { created } = await subscribeEmail(parsed.data.email, "footer");
    // Solo escribimos a quien se suscribe por primera vez (o se reactiva): evita enviar correos repetidos a terceros.
    if (created) await sendMail("newsletter_welcome", parsed.data.email, { code: "BIENVENIDA10", percent: 10 });
  } catch (error) {
    console.error("[newsletter] no se pudo suscribir:", (error as Error).message);
    return { status: "error", message: "No pudimos guardar tu suscripción. Inténtalo de nuevo en unos minutos." };
  }

  return { status: "success", message: SUCCESS };
}
