"use server";

import { unsubscribeByToken } from "@/server/repos/subscribers";
import { unsubscribeEmail } from "@/server/mail/subscribers-store";
import { verifyUnsubscribeToken } from "@/server/mail/tokens";

export type BajaState = { status: "idle" | "done" | "error"; message?: string };

/** Da de baja con el token del enlace (firmado por el módulo de correo, o el del repositorio). */
export async function unsubscribeAction(_prev: BajaState, formData: FormData): Promise<BajaState> {
  const token = String(formData.get("token") ?? "");
  try {
    const email = verifyUnsubscribeToken(token);
    if (email) {
      await unsubscribeEmail(email);
      return { status: "done" };
    }
    if (await unsubscribeByToken(token)) return { status: "done" };
  } catch (error) {
    console.error("[baja] error:", (error as Error).message);
    return { status: "error", message: "No pudimos procesar tu baja. Inténtalo de nuevo o escríbenos a hola@carosaez.cl." };
  }
  return { status: "error", message: "Este enlace no es válido o ya venció. Escríbenos a hola@carosaez.cl y te damos de baja a mano." };
}
