/**
 * Pruebas de la dirección usada para el límite por IP del ingreso (lógica pura).
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/server/auth/__tests__/client-ip.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { clientIpKey } from "../client-ip";

const from = (headers: Record<string, string>) => clientIpKey((name) => headers[name] ?? null);

test("se toma la dirección que agrega el proxy (la última), no la que escribe el visitante", () => {
  assert.equal(from({ "x-forwarded-for": "203.0.113.7" }), "203.0.113.7");
  assert.equal(from({ "x-forwarded-for": "1.2.3.4, 203.0.113.7" }), "203.0.113.7");
  assert.equal(from({ "x-forwarded-for": " 1.2.3.4 ,9.9.9.9,  203.0.113.7 " }), "203.0.113.7");
});

test("X-Envoy-External-Address manda sobre X-Forwarded-For; X-Real-IP es el último recurso", () => {
  assert.equal(from({ "x-envoy-external-address": "198.51.100.20", "x-forwarded-for": "1.2.3.4, 203.0.113.7" }), "198.51.100.20");
  assert.equal(from({ "x-real-ip": "198.51.100.21" }), "198.51.100.21");
  assert.equal(from({ "x-forwarded-for": "203.0.113.7", "x-real-ip": "198.51.100.21" }), "203.0.113.7");
});

test("sin una dirección pública fiable no hay clave (no se agrupa a todas las clientas en un cupo)", () => {
  assert.equal(from({}), null);
  for (const internal of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "10.0.12.34", "172.16.5.6", "172.31.255.1", "192.168.1.95", "169.254.169.254", "100.64.0.9", "fd00::1", "fe80::1", "0.0.0.0", "::"]) {
    assert.equal(from({ "x-forwarded-for": internal }), null, internal);
  }
  // Justo fuera de los rangos privados sí cuenta.
  assert.equal(from({ "x-forwarded-for": "172.32.0.1" }), "172.32.0.1");
  assert.equal(from({ "x-forwarded-for": "100.128.0.1" }), "100.128.0.1");
  for (const junk of ["unknown", "no-es-una-ip", "999.1.1.1", "1.2.3", "<script>", ","]) assert.equal(from({ "x-forwarded-for": junk }), null, junk);
});

test("se limpian puertos y direcciones IPv4 mapeadas", () => {
  assert.equal(from({ "x-forwarded-for": "203.0.113.7:51234" }), "203.0.113.7");
  assert.equal(from({ "x-forwarded-for": "::ffff:203.0.113.7" }), "203.0.113.7");
  assert.equal(from({ "x-forwarded-for": "[2001:db8:1:2::9]:443" }), "2001:db8:1:2::/64");
});

test("IPv6: el límite es por red /64, no por dirección", () => {
  const a = from({ "x-forwarded-for": "2800:150:11a:22b:1111:2222:3333:4444" });
  const b = from({ "x-forwarded-for": "2800:150:11a:22b:aaaa:bbbb:cccc:dddd" });
  assert.equal(a, "2800:150:11a:22b::/64");
  assert.equal(a, b);
  assert.notEqual(a, from({ "x-forwarded-for": "2800:150:11a:22c::1" }));
  assert.equal(from({ "x-forwarded-for": "2800:150::1" }), "2800:150:0:0::/64");
  assert.equal(from({ "x-forwarded-for": "2800:0150:011A:022B::1" }), "2800:150:11a:22b::/64");
});
