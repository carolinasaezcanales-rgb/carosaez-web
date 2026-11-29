/**
 * Sucursales por pagar: qué oficinas de Chilexpress se ofrecen, horario compacto y orden por cercanía.
 * Ejecutar: node --import ./src/server/shipping/__tests__/register.mjs --test src/server/shipping/__tests__/branches.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptsCollect, compactHours, distanceKm, nearest, officeToBranch, titleCase, type Branch } from "../branches";

const entrega = { serviceDescription: "Entrega de encomiendas" };

test("solo sucursales propias que entregan encomiendas", () => {
  assert.equal(acceptsCollect({ officeType: 3, officeServices: [entrega] }), true);
  assert.equal(acceptsCollect({ officeType: 4, officeServices: [entrega] }), false, "Pick Up de terceros");
  assert.equal(acceptsCollect({ officeType: 3, officeServices: [{ serviceDescription: "Envío de dinero" }] }), false);
  assert.equal(acceptsCollect({ officeType: 3 }), false);
});

test("horario compacto agrupa días seguidos", () => {
  const h = (day: string, a: string, b: string) => ({ day, initialStartHour: a, initialEndHour: b, finalStartHour: "", finalEndHour: "" });
  assert.equal(
    compactHours([h("Lunes", "09:00", "18:00"), h("Martes", "09:00", "18:00"), h("Miercoles", "09:00", "18:00"), h("Jueves", "09:00", "18:00"), h("Viernes", "09:00", "18:00"), h("Sabado", "10:00", "14:00")]),
    "Lun a vie 09:00–18:00 · Sáb 10:00–14:00",
  );
  assert.equal(compactHours([h("Miércoles", "09:00", "13:00")]), "Mié 09:00–13:00");
  assert.equal(compactHours([]), "");
});

test("oficina de Chilexpress → sucursal", () => {
  const branch = officeToBranch({
    officeCode: 3326, officeName: "CARLOS ANTUNEZ", officeType: 3, streetName: "AVENIDA PROVIDENCIA", streetNumber: 1709,
    complement: "", countyName: "PROVIDENCIA", latitude: "-33.42654000", longitude: "-70.61530000", officeServices: [entrega],
  });
  assert.deepEqual(branch && { id: branch.id, name: branch.name, address: branch.address, comuna: branch.comuna, lat: branch.lat }, {
    id: "chilexpress:3326", name: "Chilexpress Carlos Antunez", address: "Avenida Providencia 1709", comuna: "Providencia", lat: -33.42654,
  });
  assert.equal(officeToBranch({ officeName: "SIN COORDENADAS", latitude: "0", longitude: "0" }), null);
  assert.equal(titleCase("LIBERTADOR BERNARDO O'HIGGINS"), "Libertador Bernardo O'Higgins");
});

test("cercanía: ordena, limita y descarta lo lejano", () => {
  const at = (id: string, lat: number, lng: number, comuna = "Providencia"): Branch => ({ id, courier: "chilexpress", name: id, address: "", comuna, lat, lng, source: "chilexpress" });
  const home = { lat: -33.4265, lng: -70.6153 };
  const list = [at("lejos", -33.6, -70.7), at("cerca", -33.427, -70.616), at("medio", -33.44, -70.62), at("otra-ciudad", -33.02, -71.55, "Viña del Mar")];
  assert.deepEqual(nearest(list, home, { limit: 2, maxKm: 60 }).map((b) => b.id), ["cerca", "medio"]);
  assert.ok(!nearest(list, home, { limit: 10, maxKm: 60 }).some((b) => b.id === "otra-ciudad"), "Viña queda a más de 60 km");
  assert.deepEqual(nearest(list, null, { limit: 10, maxKm: 60, comuna: "Viña del Mar" }).map((b) => b.id), ["otra-ciudad"]);
  assert.ok(Math.abs(distanceKm({ lat: -33.4489, lng: -70.6693 }, { lat: -33.0472, lng: -71.6127 }) - 98) < 5, "Santiago–Valparaíso ≈ 98 km");
});
