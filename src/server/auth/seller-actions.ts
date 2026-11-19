"use server";

/**
 * Server Actions del portal de vendedoras. Next valida el origen de cada acción (CSRF); además validan con zod y
 * limitan intentos. Mensajes en español claro y corto, pensados para personas que no usan mucho el computador.
 */
import { headers } from "next/headers";
import { z } from "zod";
import { formatRut, fullMobile, isRegionId, isValidMobile, isValidRut, regionLabel } from "@/lib/chile";
import { getCurrentSeller, requestSellerOtp, signOutSeller, verifySellerOtp } from "@/server/auth/seller";
import { toSellerProfile } from "@/server/auth/seller-profile";
import { rateLimit } from "@/server/auth/seller-shared";
import type {
  CompleteSignupData,
  RegisterSellerData,
  RegisterSellerInput,
  SellerActionResult,
  SellerOtpRequestResult,
  SellerOtpVerifyResult,
  SellerProfile,
} from "@/server/auth/seller-types";
import { createSeller, getSellerByEmail, isInviteTokenValid, sellerLink, updateSeller } from "@/server/repos/sellers";

const SITE = "https://carosaez.cl";

/* ——— Ingreso ——— */

export async function requestSellerOtpAction(input: { email: string }): Promise<SellerOtpRequestResult> {
  return requestSellerOtp(input?.email);
}

export async function verifySellerOtpAction(input: { email: string; code: string }): Promise<SellerOtpVerifyResult> {
  return verifySellerOtp(input?.email, input?.code);
}

export async function signOutSellerAction(): Promise<{ ok: true }> {
  await signOutSeller();
  return { ok: true };
}

/** Perfil de la sesión actual (o null). */
export async function getMySellerProfileAction(): Promise<SellerProfile | null> {
  const seller = await getCurrentSeller();
  return seller ? toSellerProfile(seller) : null;
}

/* ——— Registro (con enlace de invitación privado) ——— */

const registerSchema = z.object({
  name: z.string().trim().min(3, { error: "Escribe tu nombre completo." }).max(80, { error: "El nombre es muy largo." }),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Revisa tu correo, parece que le falta algo." })),
  phone: z.string().trim().max(20).refine(isValidMobile, { error: "Escribe los 8 números de tu celular, después del 9." }),
  city: z.string().trim().min(2, { error: "Escribe tu ciudad o comuna." }).max(60),
  region: z.string().trim().min(2, { error: "Elige tu región." }).max(60),
  rut: z.string().trim().max(14).refine((v) => v === "" || isValidRut(v), { error: "Este RUT no es válido. ¿Lo revisas?" }).optional(),
  inviteToken: z.string().trim().max(64),
});

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
}

async function callerIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/**
 * Registra a una vendedora nueva. Valida el token de invitación (`/vendedoras/unete/<token>`), crea la ficha en
 * estado `pending` con un enlace único (slug) y envía el código de 4 números al correo. La cuenta queda `active`
 * al verificar el código con `completeSellerSignup`.
 */
export async function registerSellerAction(input: RegisterSellerInput): Promise<SellerActionResult<RegisterSellerData>> {
  const limited = rateLimit(`seller:register:ip:${await callerIp()}`, 10, 15 * 60_000);
  if (!limited.allowed) return { ok: false, code: "rate_limited", message: "Intentaste muchas veces seguidas. Espera unos minutos y vuelve a probar." };

  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid", message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error) };
  const data = parsed.data;

  if (!(await isInviteTokenValid(data.inviteToken))) {
    return { ok: false, code: "invalid_invite", message: "Este enlace de invitación no sirve o ya venció. Escríbenos por WhatsApp y te enviamos uno nuevo." };
  }

  const region = isRegionId(data.region) ? regionLabel(data.region) : data.region;
  const details = {
    name: data.name,
    phone: fullMobile(data.phone),
    city: data.city,
    region,
    ...(data.rut ? { rut: formatRut(data.rut) } : {}),
  };

  const existing = await getSellerByEmail(data.email);
  if (existing?.status === "active") {
    return { ok: false, code: "exists", message: "Ya tienes una cuenta con este correo. Ingresa con tu correo y te enviamos un código.", errors: { email: "Este correo ya está registrado." } };
  }
  if (existing?.status === "suspended") {
    return { ok: false, code: "suspended", message: "Esta cuenta está en pausa por ahora. Escríbenos por WhatsApp y la revisamos juntas." };
  }
  try {
    if (existing) await updateSeller(data.email, details, "registro");
    else await createSeller({ email: data.email, status: "pending", ...details }, "registro");
  } catch (error) {
    console.error("[sellers] registro falló:", (error as Error).message);
    return { ok: false, code: "unavailable", message: "No pudimos guardar tu registro ahora. Inténtalo de nuevo en unos minutos." };
  }

  const otp = await requestSellerOtp(data.email);
  if (!otp.ok) return { ok: false, code: otp.code, message: otp.message };
  return { ok: true, data: { email: data.email, resendIn: otp.resendIn, message: otp.message, ...(otp.devCode ? { devCode: otp.devCode } : {}) } };
}

/**
 * Último paso del registro: verifica el código de 4 números. Si es correcto la cuenta queda `active` con
 * `activatedAt`, se abre la sesión y se envía el correo de bienvenida con su enlace personal.
 */
export async function completeSellerSignup(email: string, code: string): Promise<SellerActionResult<CompleteSignupData>> {
  const result = await verifySellerOtp(email, code);
  if (!result.ok) return { ok: false, code: result.code, message: result.message };
  return { ok: true, data: { slug: result.slug, name: result.name, link: sellerLink(result.slug, SITE) } };
}
