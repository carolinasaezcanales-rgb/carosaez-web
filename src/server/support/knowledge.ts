/**
 * Base de conocimiento del centro de ayuda: lo único que el asistente puede afirmar.
 * Se arma desde las mismas fuentes que el sitio (site.ts, faq.ts, ajustes) para que nunca contradiga a la tienda.
 */
import { paymentMethodsFor } from "@/components/checkout/pricing";
import { faqGroups, plainAnswer, policy, returnShippingNote } from "@/lib/faq";
import { formatPrice } from "@/lib/format";
import { RESPONSE_SLA_HOURS } from "@/lib/support";
import { commerce, site } from "@/lib/site";
import { offeredPaymentIds } from "@/server/payments/offered";
import type { StoreSettings } from "@/server/types";

export function buildKnowledge(settings: Pick<StoreSettings, "freeShippingThreshold" | "flatShippingPrice">): string {
  const standard = commerce.shippingMethods.find((m) => m.id === "estandar");
  const flat = settings.flatShippingPrice && settings.flatShippingPrice > 0 ? settings.flatShippingPrice : (standard?.price ?? 0);
  // El express se cotiza según el destino: nunca se informa un precio fijo.
  const price = (id: string, base: number) =>
    id === "estandar" ? formatPrice(flat) : id === "express" ? "precio según destino, se ve al pagar (no hay precio fijo)" : base === 0 ? "sin costo" : formatPrice(base);
  const methods = commerce.shippingMethods
    .map((m) => `- ${m.name}: ${price(m.id, m.price)} · ${m.description}`)
    .join("\n");
  // Los medios que el servidor ofrece hoy (esta función corre en cada consulta del chat).
  const payments =
    paymentMethodsFor(offeredPaymentIds()).map((m) => `- ${m.name}: ${m.description}`).join("\n") ||
    "- Por ahora no hay pago en línea disponible: la compra se coordina por WhatsApp.";
  const faq = faqGroups
    .map((group) => `## ${group.title}\n${group.items.map((item) => `[${item.id}] P: ${item.question}\nR: ${plainAnswer(item)}`).join("\n\n")}`)
    .join("\n\n");

  return [
    `# ${site.name}`,
    `Tienda online de joyas con baño de oro 18k de 5 micras (amarillo o blanco según la pieza), sobre plata 925 o acero quirúrgico 316L: aros, collares y kits de tres pares de topos. No se venden anillos ni pulseras. Operada por Carolina Sáez, persona natural, RUT 18.147.047-K. Las joyas se seleccionan de proveedores: no son de diseño ni fabricación propia, y no afirmes dónde se diseñan ni dónde se fabrican. Las piezas de acero quirúrgico 316L son hipoalergénicas; las de plata 925 no se ofrecen como hipoalergénicas. Cada pedido llega en caja de regalo; si la clienta escribe un mensaje en la bolsa o en el checkout, va en una tarjeta. Despachos desde Santiago a todo Chile.`,
    `Contacto humano: WhatsApp ${site.phone}, correo ${site.email}, Instagram ${site.instagramHandle}. Horario de atención: ${site.hours}. Las consultas escritas se responden dentro de ${RESPONSE_SLA_HOURS} horas hábiles.`,
    `Páginas del sitio (rutas relativas): /joyas catálogo completo · /luma asesora para elegir una joya · /seguimiento estado de un pedido · /envios-y-cambios · /guia-de-tallas · /cuidados · /preguntas-frecuentes · /contacto · /ayuda centro de ayuda.`,
    `# Envíos\nPreparación del pedido: ${policy.preparation}. Envío gratis en compras sobre ${formatPrice(settings.freeShippingThreshold)}.\n${methods}\nNo se ofrece retiro: todos los pedidos se despachan (no afirmes si hay o no tienda física). Cada despacho incluye número de seguimiento por correo.`,
    `# Pagos\n${payments}`,
    `# Cambios, devoluciones y garantía\nCambios: ${commerce.returnDays} días desde que se recibe el pedido, joya sin uso, en perfecto estado y con su empaque original. Aros: por higiene solo se cambian si tienen un defecto de fabricación.\nDevoluciones (derecho a retracto, Ley 19.496): ${policy.withdrawalDays} días desde la recepción; reembolso al mismo medio de pago en ${policy.refundTime}. ${returnShippingNote}\nGarantía: ${policy.warrantyMonths} meses por defectos de fabricación (cierres, soldaduras, engastes, piedras que se sueltan sin golpe). No cubre desgaste por uso, golpes, roces ni contacto con químicos.`,
    `# Preguntas frecuentes\n${faq}`,
  ].join("\n\n");
}
