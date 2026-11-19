import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buildPurchaseEvent } from "../meta-capi";
import type { Order } from "@/server/types";

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

const order = {
  orderNumber: "CS-ABC123",
  total: 39990,
  customer: { email: "  Valentina@Correo.CL ", firstName: "Valentina", lastName: "Peña", phone: "+56 9 1234 5678" },
  address: { comuna: "Ñuñoa" },
  adTracking: { fbp: "fb.1.1.2", fbc: "fb.1.1.abc", ip: "190.1.2.3", ua: "Mozilla" },
} as unknown as Order;

test("Purchase: identificadores con hash normalizado y datos de la compra", () => {
  const e = buildPurchaseEvent(order, [{ id: "CS-AUR-01", quantity: 2, price: 19995 }], 1700000000);
  assert.equal(e.event_name, "Purchase");
  assert.equal(e.event_id, "CS-ABC123"); // deduplica con el Pixel del navegador
  assert.equal(e.event_time, 1700000000);
  const u = e.user_data as Record<string, unknown>;
  assert.deepEqual(u.em, [sha("valentina@correo.cl")]);
  assert.deepEqual(u.ph, [sha("56912345678")]);
  assert.deepEqual(u.fn, [sha("valentina")]);
  assert.deepEqual(u.ln, [sha("pena")]);
  assert.deepEqual(u.ct, [sha("nunoa")]);
  assert.deepEqual(u.country, [sha("cl")]);
  assert.equal(u.fbp, "fb.1.1.2");
  assert.equal(u.client_ip_address, "190.1.2.3");
  assert.equal(e.custom_data.currency, "CLP");
  assert.equal(e.custom_data.value, 39990);
  assert.equal(e.custom_data.num_items, 2);
  assert.deepEqual(e.custom_data.content_ids, ["CS-AUR-01"]);
});

test("Purchase: sin datos opcionales no manda claves vacías", () => {
  const bare = { ...order, customer: { ...order.customer, phone: "" }, adTracking: { fbp: "fb.1.1.2" } } as Order;
  const u = buildPurchaseEvent(bare, [], 1).user_data as Record<string, unknown>;
  assert.equal("ph" in u, false);
  assert.equal("fbc" in u, false);
  assert.equal("client_ip_address" in u, false);
});
