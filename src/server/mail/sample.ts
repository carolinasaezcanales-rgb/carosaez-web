import type { MailKind, Order } from "@/server/types";
import type { CampaignContent } from "./types";

const sampleOrder: Order = {
  orderNumber: "CS-00001A",
  status: "paid",
  createdAt: "2026-10-31T17:42:00.000Z",
  updatedAt: "2026-10-31T17:44:00.000Z",
  customer: { email: "valentina@correo.cl", firstName: "Valentina", lastName: "Rojas", phone: "+56 9 8765 4321", rut: "12.345.678-5" },
  address: { region: "Región Metropolitana", comuna: "Providencia", address: "Av. Providencia 1234", apartment: "Depto. 502", notes: "Dejar con conserjería" },
  lines: [
    { slug: "collar-estrella-del-norte", name: "Collar Estrella del Norte", option: "45 cm", unitPrice: 34990, quantity: 1, lineTotal: 34990, image: "/mail/sample/collar-estrella-del-norte-1.jpg" },
    { slug: "aros-gota-de-luz", name: "Aros Gota de Luz", unitPrice: 24990, quantity: 2, lineTotal: 49980, image: "/mail/sample/aros-gota-de-luz-1.jpg" },
    { slug: "pulsera-riviere", name: "Pulsera Rivière", option: "Plata 925", unitPrice: 39990, quantity: 1, lineTotal: 39990, image: "/mail/sample/pulsera-riviere-1.jpg" },
  ],
  subtotal: 124960,
  discount: { code: "BIENVENIDA10", percent: 10, amount: 12496 },
  shippingPrice: 0,
  total: 112464,
  giftMessage: "Para ti, que eres luz en todas mis historias.\nCon cariño, Dani.",
  shipment: {
    carrier: "chilexpress",
    serviceCode: "DHS",
    serviceName: "Chilexpress · Día hábil siguiente",
    price: 0,
    trackingNumber: "320012345678",
    trackingUrl: "https://www.chilexpress.cl/Seguimiento",
    shippedAt: "2026-11-02T14:00:00.000Z",
  },
  payment: { provider: "webpay", cardLast4: "6623", paymentTypeCode: "SI", installments: 3, authorizationCode: "1213" },
  stockReserved: true,
  newsletterOptIn: true,
  timeline: [],
};

const sampleCampaign: CampaignContent = {
  subject: "Nueva colección Luz: destellos para tu día a día",
  preheader: "Plata 925 con circones que atrapan la luz. Ya disponible.",
  eyebrow: "Colección Luz",
  headline: "Destellos que *te acompañan*",
  blocks: [
    { type: "image", src: "/mail/sample/hero-main.jpg", alt: "Joyas de la colección Luz", href: "/colecciones/luz" },
    {
      type: "text",
      heading: "Pequeños recordatorios de lo increíble que eres",
      body: "Elegimos las piezas de la colección Luz para esos días en que quieres sentirte tú, con un toque de brillo.\n\nBaño de oro 18k, circonias que atrapan la luz y presentación lista para regalar.",
      align: "center",
    },
    { type: "button", label: "Ver la colección", href: "/colecciones/luz", variant: "primary" },
    { type: "divider" },
    {
      type: "products",
      title: "Las favoritas de la semana",
      items: [
        { name: "Collar Punto de Luz", subtitle: "Plata 925", price: 29990, image: "/mail/sample/collar-punto-de-luz-1.jpg", href: "/joyas/collar-punto-de-luz" },
        { name: "Aros Gota de Luz", subtitle: "Baño de oro 18k", price: 24990, compareAtPrice: 29990, image: "/mail/sample/aros-gota-de-luz-1.jpg", href: "/joyas/aros-gota-de-luz" },
        { name: "Pulsera Rivière", subtitle: "Plata 925", price: 39990, image: "/mail/sample/pulsera-riviere-1.jpg", href: "/joyas/pulsera-riviere" },
        { name: "Anillo Halo", subtitle: "Plata 925", price: 27990, image: "/mail/sample/anillo-halo-1.jpg", href: "/joyas/anillo-halo" },
      ],
    },
    { type: "button", label: "Ver todas las joyas", href: "/joyas", variant: "outline" },
  ],
};

/**
 * Datos de ejemplo para previsualizar cada plantilla (/dev/correos y la página de plantillas del admin).
 * Siempre devuelve objetos nuevos: se pueden mutar sin efectos.
 */
export function previewMailData(kind: MailKind): unknown {
  const order = structuredClone(sampleOrder);
  switch (kind) {
    case "otp":
      return { code: "482915", name: "Valentina" };
    case "admin_otp":
      return { code: "48291573" };
    case "welcome":
      return { name: "Valentina" };
    case "seller_otp":
      return { code: "4829", name: "Marta" };
    case "seller_welcome":
      return { name: "Marta", slug: "marta-gonzalez-4f2" };
    case "seller_withdrawal_paid":
      return { name: "Marta", amount: 18500, bank: "Banco Estado", accountLast4: "4821", transferRef: "TRX-20261101-01", paidAt: "2026-11-01T15:20:00.000Z" };
    case "seller_sale":
      return { name: "Marta", amount: 1999, base: 39990, items: 2, ratePercent: 5 };
    case "seller_commission_available":
      return { name: "Marta", amount: 1999, available: 6500 };
    case "order_confirmation":
      return { order, etaText: "3 a 5 días hábiles" };
    case "order_shipped":
      return { order, etaText: "1 a 2 días hábiles" };
    case "order_delivered":
      return { order };
    case "newsletter_welcome":
      return { code: "BIENVENIDA10", percent: 10, email: "valentina@correo.cl" };
    case "newsletter_campaign":
      return structuredClone(sampleCampaign);
    case "cart_recovery":
      return {
        name: "Valentina",
        reminder: 1,
        code: "BIENVENIDA10",
        percent: 10,
        email: "valentina@correo.cl",
        items: [
          { slug: "collar-estrella-del-norte", name: "Collar Estrella del Norte", option: "45 cm", unitPrice: 34990, quantity: 1, image: "/mail/sample/collar-estrella-del-norte-1.jpg" },
          { slug: "aros-gota-de-luz", name: "Aros Gota de Luz", unitPrice: 24990, quantity: 2, image: "/mail/sample/aros-gota-de-luz-1.jpg" },
          { slug: "pulsera-riviere", name: "Pulsera Rivière", option: "Plata 925", unitPrice: 39990, quantity: 1, image: "/mail/sample/pulsera-riviere-1.jpg" },
          { slug: "anillo-halo", name: "Anillo Halo", option: "Talla 7", unitPrice: 27990, quantity: 1, image: "/mail/sample/anillo-halo-1.jpg" },
        ],
      };
    case "contact_received":
      return { name: "Valentina Rojas", reasonLabel: "Estado de mi pedido", order: "CS-00001A", ticket: "CS-7Q2M9X", message: "Hola, hice un pedido el viernes y quería saber si ya fue despachado. ¡Es un regalo de cumpleaños! Gracias." };
    case "contact_admin":
      return { name: "Valentina Rojas", email: "valentina@correo.cl", phone: "+56 9 8765 4321", reasonLabel: "Estado de mi pedido", order: "CS-00001A", ticket: "CS-7Q2M9X", message: "Hola, hice un pedido el viernes y quería saber si ya fue despachado. ¡Es un regalo de cumpleaños! Gracias." };
    case "admin_new_order":
      return { order, etaText: "3 a 5 días hábiles" };
    case "admin_shipping_notice":
      return {
        subject: "Etiqueta lista para el pedido CS-00001A",
        eyebrow: "Envíos",
        headline: "Etiqueta *lista* para imprimir",
        message: "Chilexpress generó la orden de transporte del pedido CS-00001A.",
        details: [
          { label: "Pedido", value: "CS-00001A" },
          { label: "N.º de seguimiento (OT)", value: "712678919455" },
          { label: "Destino", value: "Av. Providencia 1234, Providencia" },
        ],
        actions: [
          { label: "Abrir pedido en el admin", href: "/admin/pedidos/CS-00001A" },
          { label: "Descargar etiqueta", href: "/api/envio/etiqueta?k=private/labels/chilexpress/712678919455.pdf", variant: "outline" },
        ],
      };
    case "admin_low_stock":
      return {
        threshold: 5,
        items: [
          { slug: "collar-estrella-del-norte", name: "Collar Estrella del Norte", option: "45 cm", stock: 2 },
          { slug: "aros-gota-de-luz", name: "Aros Gota de Luz", stock: 0 },
          { slug: "anillo-halo", name: "Anillo Halo", option: "Talla 7", stock: 4 },
        ],
      };
  }
}
