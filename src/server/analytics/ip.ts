/**
 * Huella e IP enmascarada para la analítica de visitas (solo servidor).
 * La IP en claro nunca se guarda: `ipHash` = SHA-256(sal diaria + IP), con una sal derivada de un secreto del
 * servidor y del día (cambia cada día, así no sirve para seguir a una persona entre días); `ipMasked` es la versión parcial.
 */
import { createHash } from "node:crypto";

/** Quita puertos, corchetes y prefijos IPv4-mapeados (`::ffff:1.2.3.4`). */
export function cleanIp(raw: string | null | undefined): string {
  let ip = (raw ?? "").split(",")[0].trim();
  if (!ip) return "";
  if (ip.startsWith("[")) ip = ip.slice(1, ip.indexOf("]") === -1 ? undefined : ip.indexOf("]"));
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":"));
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) ip = mapped[1];
  return ip.toLowerCase();
}

/** IPv4 → `a.b.x.x`; IPv6 → primeros 2 bloques + `::`. */
export function maskIp(raw: string | null | undefined): string {
  const ip = cleanIp(raw);
  if (!ip) return "";
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const [a, b] = ip.split(".");
    return `${a}.${b}.x.x`;
  }
  if (ip.includes(":")) {
    const head = ip.split(":").slice(0, 2).map((g) => g || "0");
    return `${head.join(":")}::`;
  }
  return "";
}

/** `day` en formato YYYYMMDD (hora de Santiago). */
export function hashIp(raw: string | null | undefined, day: string, secret = process.env.SESSION_SECRET ?? ""): string {
  const ip = cleanIp(raw);
  if (!ip) return "";
  const salt = createHash("sha256").update(`cs-visits:${secret}:${day}`).digest("hex");
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}
