"use server";

/**
 * Modal de bienvenida: la persona ya verificó su correo con el código (OTP), así que hay sesión de 30 días.
 * Aquí se completa el alta: ficha de clienta (origen «bienvenida»), suscripción al newsletter y correo con el 10 %.
 * Idempotente: repetir la acción no reenvía el correo ni cambia el origen.
 */
import { getCustomerSession } from "@/server/auth/customer";
import type { ActionResult } from "@/server/auth/customer-types";
import { getCustomer, upsertCustomer } from "@/server/repos/customers";
import { subscribe } from "@/server/repos/subscribers";
import { sendMail } from "@/server/mail/send";
import { commerce } from "@/lib/site";

const WELCOME_CODE = "BIENVENIDA10";

export type WelcomeResult = {
  /** Código de descuento (solo si aún no ha comprado). */
  code?: string;
  percent?: number;
  /** true si es su primera vez en el modal (se le envió el correo ahora). */
  firstTime: boolean;
  /** false si ya tiene compras: el 10 % es solo para la primera compra. */
  eligible: boolean;
};

/** Una cuenta recién creada (< 15 min) por el flujo OTP se considera creada desde el modal. */
const FRESH_MS = 15 * 60 * 1000;

export async function claimWelcomeAction(): Promise<ActionResult<WelcomeResult>> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, message: "Tu sesión terminó. Ingresa de nuevo para continuar." };
  const email = session.email;

  const before = await getCustomer(email);
  const firstTime = !before?.welcomeAt;
  const fresh = !before || Date.now() - new Date(before.createdAt).getTime() < FRESH_MS;
  const eligible = (before?.ordersCount ?? 0) === 0;

  try {
    await subscribe(email, "bienvenida");
    await upsertCustomer({
      email,
      marketingOptIn: true,
      ...(before?.source ? {} : { source: fresh ? "bienvenida" : "registro" }),
      ...(firstTime ? { welcomeAt: new Date().toISOString() } : {}),
    });
  } catch (error) {
    console.error("[bienvenida] no se pudo guardar:", (error as Error).message);
    return { ok: false, message: "No pudimos terminar tu registro. Inténtalo de nuevo en unos minutos." };
  }

  // El correo con el código sale una sola vez y solo si el 10 % le corresponde (primera compra).
  if (firstTime && eligible) {
    try {
      await sendMail("newsletter_welcome", email, { email, code: WELCOME_CODE, percent: commerce.discountCodes[WELCOME_CODE]?.percent ?? 10 });
    } catch (error) {
      console.error("[bienvenida] no se pudo enviar el correo:", (error as Error).message);
    }
  }

  return {
    ok: true,
    data: { firstTime, eligible, ...(eligible ? { code: WELCOME_CODE, percent: commerce.discountCodes[WELCOME_CODE]?.percent ?? 10 } : {}) },
  };
}
