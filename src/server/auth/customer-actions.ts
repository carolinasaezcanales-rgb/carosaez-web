"use server";

/**
 * Server Actions de la cuenta del comprador. Next valida el origen de cada acción (CSRF); además todas exigen sesión
 * (salvo solicitar/verificar OTP) y validan con zod. Los datos personales solo se leen/escriben para el correo de la sesión.
 */
import { DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { formatMobile, formatRut, isComunaOf, isRegionId, isValidMobile, isValidRut } from "@/lib/chile";
import { ddb, table } from "@/server/aws";
import {
  deleteCognitoUser,
  getCustomerSession,
  requestOtp,
  signOut,
  verifyOtp,
  type OtpRequestResult,
  type OtpVerifyResult,
} from "@/server/auth/customer";
import type { ActionResult, CustomerProfile, SavedAddress } from "@/server/auth/customer-types";
import { getCustomer, removeAddress, saveAddress, upsertCustomer } from "@/server/repos/customers";
import { getSubscriber, subscribe, unsubscribeByToken } from "@/server/repos/subscribers";
import type { Customer } from "@/server/types";

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export async function requestOtpAction(input: { email: string }): Promise<OtpRequestResult> {
  return requestOtp(input?.email);
}

export async function verifyOtpAction(input: { email: string; code: string }): Promise<
  OtpVerifyResult & { profile?: CustomerProfile }
> {
  const result = await verifyOtp(input?.email, input?.code);
  if (!result.ok) return result;
  return { ...result, profile: (await loadProfile(result.email)) ?? undefined };
}

export async function signOutAction(): Promise<{ ok: true }> {
  await signOut();
  return { ok: true };
}

/* ——— Perfil ——— */

function toProfile(customer: Customer | null, email: string, subscribed: boolean): CustomerProfile {
  return {
    email,
    firstName: customer?.firstName ?? "",
    lastName: customer?.lastName ?? "",
    phone: customer?.phone ?? "",
    rut: customer?.rut ?? "",
    addresses: (customer?.addresses ?? []) as SavedAddress[],
    marketingOptIn: subscribed,
    memberSince: customer?.createdAt,
  };
}

async function loadProfile(email: string): Promise<CustomerProfile | null> {
  const [customer, subscriber] = await Promise.all([getCustomer(email), getSubscriber(email)]);
  return toProfile(customer, email, subscriber?.status === "subscribed");
}

/** Perfil de la sesión actual (o null): el checkout lo usa para autocompletar. */
export async function getMyProfileAction(): Promise<CustomerProfile | null> {
  const session = await getCustomerSession();
  return session ? loadProfile(session.email) : null;
}

const nameField = z.string().trim().max(60);
const profileSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  phone: z.string().trim().max(20).refine((v) => v === "" || isValidMobile(v), { error: "Ingresa los 8 dígitos de tu celular." }),
  rut: z.string().trim().max(14).refine((v) => v === "" || isValidRut(v), { error: "Este RUT no es válido. ¿Lo revisas?" }),
});

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

export async function updateProfileAction(input: z.input<typeof profileSchema>): Promise<ActionResult> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, message: "Tu sesión terminó. Ingresa de nuevo para continuar." };
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error) };
  const { firstName, lastName, phone, rut } = parsed.data;
  await upsertCustomer({
    email: session.email,
    firstName,
    lastName,
    phone: phone ? formatMobile(phone) : "",
    rut: rut ? formatRut(rut) : "",
  });
  return { ok: true };
}

/* ——— Direcciones ——— */

const addressSchema = z.object({
  id: z.string().trim().max(20).optional(),
  label: z.string().trim().max(30).optional(),
  region: z.string().refine(isRegionId, { error: "Elige tu región." }),
  comuna: z.string().trim().min(1, { error: "Elige tu comuna." }).max(60),
  address: z.string().trim().min(3, { error: "Ingresa tu calle y número." }).max(120),
  apartment: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(240).optional(),
  default: z.boolean().optional(),
});

export async function saveAddressAction(input: z.input<typeof addressSchema>): Promise<ActionResult<SavedAddress>> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, message: "Tu sesión terminó. Ingresa de nuevo para continuar." };
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error) };
  if (!isComunaOf(parsed.data.region, parsed.data.comuna)) {
    return { ok: false, message: "Elige una comuna de tu región.", errors: { comuna: "Elige una comuna de tu región." } };
  }
  if (parsed.data.id) {
    const mine = await getCustomer(session.email);
    if (!mine?.addresses.some((a) => a.id === parsed.data.id)) return { ok: false, message: "No encontramos esa dirección." };
  }
  const saved = await saveAddress(session.email, parsed.data);
  return { ok: true, data: saved as SavedAddress };
}

export async function removeAddressAction(input: { id: string }): Promise<ActionResult> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, message: "Tu sesión terminó. Ingresa de nuevo para continuar." };
  await removeAddress(session.email, String(input?.id ?? "").slice(0, 20));
  return { ok: true };
}

/* ——— Newsletter ——— */

export async function setNewsletterAction(input: { subscribed: boolean }): Promise<ActionResult> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, message: "Tu sesión terminó. Ingresa de nuevo para continuar." };
  if (input?.subscribed) {
    await subscribe(session.email, "registro");
  } else {
    const current = await getSubscriber(session.email);
    if (current?.status === "subscribed") await unsubscribeByToken(current.unsubscribeToken);
  }
  await upsertCustomer({ email: session.email, marketingOptIn: Boolean(input?.subscribed) });
  return { ok: true };
}

/** Suscripción al crear la cuenta en el checkout (con el correo ya verificado por OTP). */
export async function subscribeMeAction(): Promise<ActionResult> {
  return setNewsletterAction({ subscribed: true });
}

/* ——— Eliminar cuenta ——— */

export async function deleteAccountAction(input: { confirm: string }): Promise<ActionResult> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, message: "Tu sesión terminó. Ingresa de nuevo para continuar." };
  if (emailSchema.safeParse(input?.confirm).data !== session.email) {
    return { ok: false, message: "Escribe tu correo exactamente para confirmar.", errors: { confirm: "No coincide con tu correo." } };
  }
  // Los pedidos se conservan (obligación tributaria); se borra la ficha, la suscripción y el usuario de acceso.
  const subscriber = await getSubscriber(session.email);
  if (subscriber?.status === "subscribed") await unsubscribeByToken(subscriber.unsubscribeToken);
  await ddb().send(new DeleteCommand({ TableName: table("customers"), Key: { email: session.email } }));
  await signOut();
  try {
    await deleteCognitoUser(session.email);
  } catch (error) {
    console.error("[auth] no se pudo eliminar el usuario de Cognito:", (error as { name?: string })?.name);
  }
  return { ok: true };
}
