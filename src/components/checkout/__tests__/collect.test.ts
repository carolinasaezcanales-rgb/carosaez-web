/**
 * Envío por pagar: validación del checkout y textos que reemplazan al monto.
 * Ejecutar: node --import ./src/lib/pricing/__tests__/register.mjs --test src/components/checkout/__tests__/collect.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COLLECT_LABEL, collectFieldErrors, collectServiceName, isCollectShipment, shippingAmountLabel } from "@/lib/shipping-collect";

test("por pagar a domicilio: no pide courier ni sucursal", () => {
  assert.deepEqual(collectFieldErrors({ collectMode: "domicilio" }), {});
  assert.deepEqual(collectFieldErrors({ collectMode: "domicilio", collectCourier: "", collectBranch: "" }), {});
});

test("por pagar: hay que elegir domicilio o sucursal", () => {
  const message = "Elige si lo recibes en tu domicilio o lo retiras en una sucursal.";
  assert.equal(collectFieldErrors({}).collectMode, message);
  assert.equal(collectFieldErrors({ collectMode: "" }).collectMode, message);
  assert.equal(collectFieldErrors({ collectMode: "oficina" }).collectMode, message);
});

test("por pagar en sucursal: courier conocido y sucursal escrita", () => {
  assert.deepEqual(collectFieldErrors({ collectMode: "sucursal", collectBranch: "Providencia" }), { collectCourier: "Elige el courier." });
  assert.ok(collectFieldErrors({ collectMode: "sucursal", collectCourier: "dhl", collectBranch: "Providencia" }).collectCourier);
  assert.deepEqual(collectFieldErrors({ collectMode: "sucursal", collectCourier: "starken" }), { collectBranch: "Escribe la sucursal donde quieres retirarlo." });
  assert.ok(collectFieldErrors({ collectMode: "sucursal", collectCourier: "starken", collectBranch: "  ab " }).collectBranch);
  assert.ok(collectFieldErrors({ collectMode: "sucursal", collectCourier: "starken", collectBranch: "x".repeat(161) }).collectBranch);
  for (const courier of ["chilexpress", "starken", "bluex"]) {
    assert.deepEqual(collectFieldErrors({ collectMode: "sucursal", collectCourier: courier, collectBranch: " Sucursal Providencia " }), {}, courier);
  }
});

test("textos: el envío por pagar nunca muestra un monto", () => {
  const format = (value: number) => `CLP ${value}`;
  assert.equal(shippingAmountLabel({ carrier: "por_pagar" }, 0, format), COLLECT_LABEL);
  assert.equal(shippingAmountLabel({ carrier: "por_pagar" }, 3500, format), COLLECT_LABEL);
  assert.equal(shippingAmountLabel({ carrier: "chilexpress" }, 0, format), "Gratis");
  assert.equal(shippingAmountLabel({ carrier: "chilexpress" }, 3990, format), "CLP 3990");
  assert.equal(isCollectShipment({ carrier: "por_pagar" }), true);
  assert.equal(isCollectShipment(null), false);
  assert.equal(collectServiceName({ mode: "domicilio" }), "Por pagar (pago en destino) · A domicilio");
  assert.equal(
    collectServiceName({ mode: "sucursal", courier: "starken", branch: " Providencia " }),
    "Por pagar (pago en destino) · Retiro en sucursal Starken: Providencia",
  );
  assert.doesNotMatch(collectServiceName({ mode: "sucursal", courier: "bluex", branch: "Copec Las Condes" }), /\$|\d{3,}/);
});
