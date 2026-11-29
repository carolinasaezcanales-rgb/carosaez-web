/**
 * Dirección de quien hace la petición, SOLO para limitar abusos del ingreso (nunca se guarda ni se registra).
 * Lógica pura (se prueba con `node --test`).
 *
 * En Kilby la entrada (Envoy) pone la dirección real del visitante en `X-Envoy-External-Address` y la agrega AL FINAL
 * de `X-Forwarded-For`. Lo que el visitante escriba al principio de esa cabecera no es de fiar, por eso nunca se lee
 * la primera entrada. Si lo único que se ve es una dirección interna (el propio proxy, localhost) se devuelve null y
 * no se aplica el límite por IP: es preferible a meter a todas las clientas en un mismo cupo.
 */
import { BlockList, isIP } from "node:net";
import { cleanIp } from "@/server/analytics/ip";

const internal = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
] as const) {
  internal.addSubnet(net, bits, "ipv4");
}
internal.addSubnet("fc00::", 7, "ipv6");
internal.addSubnet("fe80::", 10, "ipv6");
internal.addAddress("::1", "ipv6");
internal.addAddress("::", "ipv6");

/** Los primeros 64 bits de una IPv6 (una casa o un equipo recibe un /64 entero: se limita por red, no por dirección). */
function ipv6Network(ip: string): string {
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * Clave para el límite por IP, o null si no hay una dirección pública fiable.
 * `get` es `Headers.get` (o equivalente): nombres en minúsculas.
 */
export function clientIpKey(get: (name: string) => string | null | undefined): string | null {
  const forwarded = (get("x-forwarded-for") ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  const raw = get("x-envoy-external-address")?.trim() || forwarded.at(-1) || get("x-real-ip")?.trim() || "";
  const ip = cleanIp(raw);
  const family = isIP(ip);
  if (!family) return null;
  if (internal.check(ip, family === 6 ? "ipv6" : "ipv4")) return null;
  return family === 6 ? ipv6Network(ip) : ip;
}
