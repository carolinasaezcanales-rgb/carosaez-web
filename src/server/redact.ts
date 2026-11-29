/**
 * Datos personales y secretos fuera de los registros: nunca se escribe un correo completo en la consola ni un código
 * de acceso en el registro de correos. Sin dependencias (lo usan el ingreso de clientas y el envío de correos; se prueba con `node --test`).
 */

/** `valentina@correo.cl` → `v***@correo.cl`. Cualquier cosa que no parezca un correo → `***`. */
export function maskEmail(value: unknown): string {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1 || /\s/.test(email)) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

/** Enmascara todo lo que parezca un correo dentro de un texto (p. ej. un mensaje de error de SES). */
export function scrubEmails(text: unknown): string {
  return String(text ?? "").replace(/[^\s@<>()[\],;:"']+@[^\s@<>()[\],;:"']+/g, (match) => maskEmail(match));
}

/** Tacha los códigos numéricos (4 o más dígitos seguidos) de un texto, p. ej. el asunto «482915 es tu código…». */
export const maskCodes = (text: string): string => text.replace(/\d{4,}/g, "••••••");
