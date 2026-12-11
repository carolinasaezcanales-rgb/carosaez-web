import { GetAccountCommand, GetEmailIdentityCommand } from "@aws-sdk/client-sesv2";
import { ses } from "@/server/aws";
import { serverEnv } from "@/server/env";
import { offeredPaymentIds } from "@/server/payments/offered";
import { getShippingStatus } from "@/server/shipping";
import type { IntegrationStatus } from "../settings-schema";

/** Estado de las integraciones. Nunca devuelve secretos: solo estados y etiquetas. */
export async function integrationStatuses(): Promise<IntegrationStatus[]> {
  const out: IntegrationStatus[] = [];

  // SES
  try {
    const domain = serverEnv.mail.from.match(/@([^>\s]+)/)?.[1] ?? "carosaez.cl";
    const [identity, account] = await Promise.all([
      ses().send(new GetEmailIdentityCommand({ EmailIdentity: domain })).catch(() => null),
      ses().send(new GetAccountCommand({})).catch(() => null),
    ]);
    const verified = identity?.VerifiedForSendingStatus === true;
    const production = account?.ProductionAccessEnabled === true;
    out.push({
      id: "ses",
      label: "Correo (Amazon SES)",
      state: verified ? (production ? "ok" : "warn") : identity ? "warn" : "off",
      value: !identity ? "No se pudo verificar" : verified ? (production ? "Dominio verificado · producción" : "Dominio verificado · modo prueba") : "Dominio sin verificar",
      detail: `Remitente ${serverEnv.mail.from}${production ? "" : ". En modo prueba SES solo entrega a direcciones verificadas: solicita acceso a producción para enviar a toda la lista."}`,
    });
  } catch {
    out.push({ id: "ses", label: "Correo (Amazon SES)", state: "off", value: "No se pudo verificar", detail: "Sin acceso a la API de SES desde este entorno." });
  }

  // Webpay
  const offered = offeredPaymentIds();
  const prodWebpay = serverEnv.webpay.environment === "production";
  out.push({
    id: "webpay",
    label: "Pagos (Webpay Plus)",
    state: prodWebpay ? (serverEnv.webpay.commerceCode && serverEnv.webpay.apiKeySecret ? "ok" : "warn") : "warn",
    value: prodWebpay ? "Producción" : "Integración (pruebas)",
    detail: prodWebpay
      ? serverEnv.webpay.commerceCode && serverEnv.webpay.apiKeySecret ? "Cobra con tarjetas reales." : "Falta el código de comercio o la clave secreta."
      : `Solo acepta tarjetas de prueba de Transbank: no cobra de verdad.${offered.includes("webpay") ? "" : " El checkout no lo ofrece."}`,
  });

  // Mercado Pago
  const mercadoPago = offered.includes("mercadopago");
  out.push({
    id: "mercadopago",
    label: "Pagos (Mercado Pago)",
    state: mercadoPago ? "ok" : "off",
    value: mercadoPago ? "Activo" : "Sin credencial",
    detail: mercadoPago
      ? `Cobra de verdad: tarjetas de crédito, débito y prepago.${serverEnv.mercadopago.webhookSecret ? " Los avisos se validan con firma." : ""}`
      : "Falta MP_ACCESS_TOKEN: el checkout no lo ofrece.",
  });
  if (offered.length === 0) {
    out.push({ id: "pagos", label: "Pagos en línea", state: "off", value: "Ningún medio disponible", detail: "El checkout avisa que no se puede pagar en línea." });
  }

  // Transportistas
  try {
    const s = getShippingStatus();
    const label = (id: "chilexpress" | "bluex") => (s.carriers[id].quote === "live" ? "API conectada" : "tarifas de respaldo");
    out.push({
      id: "carriers",
      label: "Transportistas",
      state: s.mode === "live" ? "ok" : s.mode === "mixed" ? "warn" : "warn",
      value: s.mode === "live" ? "API conectada" : s.mode === "mixed" ? "Parcial" : "Tarifas de respaldo",
      detail: `Chilexpress: ${label("chilexpress")} · Blue Express: ${label("bluex")}. Con respaldo se usan las tarifas por zona de más abajo.`,
    });
  } catch {
    out.push({ id: "carriers", label: "Transportistas", state: "warn", value: "Tarifas de respaldo", detail: "No se pudo leer el estado de las APIs." });
  }

  // Cognito
  const adminOk = Boolean(serverEnv.cognito.adminPoolId && serverEnv.cognito.adminClientId);
  const custOk = Boolean(serverEnv.cognito.customerPoolId && serverEnv.cognito.customerClientId);
  out.push({
    id: "cognito",
    label: "Acceso (Cognito)",
    state: adminOk && custOk ? "ok" : "warn",
    value: adminOk && custOk ? "Configurado" : "Incompleto",
    detail: `Administración: ${adminOk ? "lista" : "sin configurar"} · Clientas: ${custOk ? "lista" : "sin configurar"}.`,
  });

  // Medios
  out.push({
    id: "media",
    label: "Imágenes (S3 + CloudFront)",
    state: process.env.DATABASE_URL || (serverEnv.media.bucket && serverEnv.media.baseUrl) ? "ok" : "warn",
    value: process.env.DATABASE_URL ? "PostgreSQL" : serverEnv.media.bucket ? "Configurado" : "Sin configurar",
    detail: process.env.DATABASE_URL
      ? "Las fotos subidas se guardan en la base de datos (AVIF) y se sirven desde /media."
      : serverEnv.media.bucket
        ? "Las fotos subidas se sirven desde el CDN."
        : "Falta MEDIA_BUCKET: no se pueden subir imágenes.",
  });

  // Entorno
  out.push({
    id: "env",
    label: "Entorno",
    state: serverEnv.isProduction ? "ok" : "warn",
    value: serverEnv.isProduction ? "Producción" : "Local / pruebas",
    detail: serverEnv.isProduction ? "Los correos salen a cualquier destinatario." : `Los correos solo salen a: ${serverEnv.mail.localAllowlist.join(", ") || "nadie"}.`,
  });
  return out;
}
