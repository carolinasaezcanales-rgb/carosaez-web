/**
 * Pruebas de las reglas de carritos abandonados (puras).
 * Ejecutar: node --import ./src/server/shipping/__tests__/register.mjs --test src/server/carts/__tests__/rules.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cartStatus, dueReminder, isAbandoned, isQuietHours, itemsKey, santiagoHour, summarizeCarts } from "../rules";

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.parse("2026-11-02T15:00:00.000Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const item = { slug: "aros-gota-de-luz", name: "Aros Gota de Luz", quantity: 1, unitPrice: 24990 };
const cart = (over: Partial<{ updatedAt: string; remindersSentAt: string[]; recoveredAt: string; items: (typeof item)[] }> = {}) => ({
  items: [item],
  subtotal: 24990,
  updatedAt: ago(0),
  ...over,
});

test("abandonado: con ítems, más de 60 min sin cambios y sin recuperar", () => {
  assert.equal(isAbandoned(cart({ updatedAt: ago(61 * MIN) }), NOW), true);
  assert.equal(isAbandoned(cart({ updatedAt: ago(60 * MIN) }), NOW), false, "justo 60 min aún no");
  assert.equal(isAbandoned(cart({ updatedAt: ago(10 * MIN) }), NOW), false);
  assert.equal(isAbandoned(cart({ updatedAt: ago(5 * HOUR), items: [] }), NOW), false, "bolsa vacía");
  assert.equal(isAbandoned(cart({ updatedAt: ago(5 * HOUR), recoveredAt: ago(HOUR) }), NOW), false, "recuperado");
  assert.equal(isAbandoned(undefined, NOW), false);
  assert.equal(isAbandoned(cart({ updatedAt: "no-es-fecha" }), NOW), false);
  assert.equal(isAbandoned(cart({ updatedAt: ago(130 * MIN) }), NOW, 120), true, "minAge configurable");
});

test("hora de Santiago y ventana nocturna 22:00-08:00", () => {
  // Noviembre: Chile en horario de verano (UTC-3).
  assert.equal(santiagoHour(Date.parse("2026-11-02T15:00:00Z")), 12);
  assert.equal(isQuietHours(Date.parse("2026-11-02T15:00:00Z")), false); // 12:00
  assert.equal(isQuietHours(Date.parse("2026-11-03T00:59:00Z")), false); // 21:59
  assert.equal(isQuietHours(Date.parse("2026-11-03T01:00:00Z")), true); // 22:00
  assert.equal(isQuietHours(Date.parse("2026-11-03T05:00:00Z")), true); // 02:00
  assert.equal(isQuietHours(Date.parse("2026-11-03T10:59:00Z")), true); // 07:59
  assert.equal(isQuietHours(Date.parse("2026-11-03T11:00:00Z")), false); // 08:00
  // Junio: horario de invierno (UTC-4).
  assert.equal(santiagoHour(Date.parse("2026-06-10T12:00:00Z")), 8);
  assert.equal(isQuietHours(Date.parse("2026-06-10T11:59:00Z")), true); // 07:59
  assert.equal(isQuietHours(Date.parse("2026-06-10T12:00:00Z")), false); // 08:00
});

test("recordatorio 1 a las 2 h del último cambio", () => {
  assert.equal(dueReminder(cart({ updatedAt: ago(119 * MIN) }), NOW), null);
  assert.equal(dueReminder(cart({ updatedAt: ago(2 * HOUR) }), NOW), 1);
  assert.equal(dueReminder(cart({ updatedAt: ago(20 * HOUR) }), NOW), 1, "si salió tarde (noche), igual toca el 1");
});

test("recordatorio 2 a las 48 h, solo tras el 1 y con 12 h de separación", () => {
  const first = { remindersSentAt: [ago(40 * HOUR)] };
  assert.equal(dueReminder(cart({ updatedAt: ago(47 * HOUR), ...first }), NOW), null);
  assert.equal(dueReminder(cart({ updatedAt: ago(48 * HOUR), ...first }), NOW), 2);
  assert.equal(dueReminder(cart({ updatedAt: ago(48 * HOUR), remindersSentAt: [ago(5 * HOUR)] }), NOW), null, "el 1 salió hace <12 h");
  assert.equal(dueReminder(cart({ updatedAt: ago(60 * HOUR), remindersSentAt: [ago(40 * HOUR), ago(HOUR)] }), NOW), null, "máximo 2");
});

test("no hay recordatorio para vacíos, recuperados ni carritos viejos", () => {
  assert.equal(dueReminder(cart({ updatedAt: ago(5 * HOUR), items: [] }), NOW), null);
  assert.equal(dueReminder(cart({ updatedAt: ago(5 * HOUR), recoveredAt: ago(HOUR) }), NOW), null);
  assert.equal(dueReminder(cart({ updatedAt: ago(8 * 24 * HOUR) }), NOW), null, "más de 7 días");
  assert.equal(dueReminder(null, NOW), null);
});

test("estado del carrito", () => {
  assert.equal(cartStatus(cart({ updatedAt: ago(10 * MIN) }), NOW), "active");
  assert.equal(cartStatus(cart({ updatedAt: ago(3 * HOUR) }), NOW), "abandoned");
  assert.equal(cartStatus(cart({ updatedAt: ago(3 * HOUR), remindersSentAt: [ago(HOUR)] }), NOW), "reminded1");
  assert.equal(cartStatus(cart({ updatedAt: ago(50 * HOUR), remindersSentAt: [ago(40 * HOUR), ago(HOUR)] }), NOW), "reminded2");
  assert.equal(cartStatus(cart({ updatedAt: ago(3 * HOUR), recoveredAt: ago(HOUR) }), NOW), "recovered");
});

test("clave de contenido: independiente del orden, sensible a cantidad y opción", () => {
  const a = { slug: "a", quantity: 1 };
  const b = { slug: "b", option: "45 cm", quantity: 2 };
  assert.equal(itemsKey([a, b]), itemsKey([b, a]));
  assert.notEqual(itemsKey([a, b]), itemsKey([a, { ...b, quantity: 3 }]));
  assert.notEqual(itemsKey([a, b]), itemsKey([a, { ...b, option: "50 cm" }]));
});

test("métricas: abandonados, valor, recordatorios y recuperación", () => {
  const stats = summarizeCarts(
    [
      cart({ updatedAt: ago(10 * MIN) }), // activo
      cart({ updatedAt: ago(3 * HOUR) }), // abandonado
      { ...cart({ updatedAt: ago(3 * HOUR), remindersSentAt: [ago(HOUR)] }), subtotal: 50000 }, // recordado 1
      { ...cart({ updatedAt: ago(30 * HOUR), remindersSentAt: [ago(20 * HOUR)], recoveredAt: ago(2 * HOUR) }), subtotal: 30000 }, // recuperado
      cart({ updatedAt: ago(40 * 24 * HOUR) }), // fuera de la ventana de 30 días
      cart({ updatedAt: ago(5 * HOUR), recoveredAt: ago(HOUR) }), // pagó sin recordatorio: no cuenta como recuperado por correo
    ],
    NOW,
    30,
  );
  assert.equal(stats.active, 1);
  assert.equal(stats.abandoned, 2);
  assert.equal(stats.abandonedValue, 24990 + 50000);
  assert.equal(stats.remindersSent, 2);
  assert.equal(stats.reminded, 2);
  assert.equal(stats.recovered, 1);
  assert.equal(stats.recoveredValue, 30000);
  assert.equal(stats.recoveryRate, 50);
});
