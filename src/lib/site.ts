export const site = {
  name: "Caro Sáez Joyas",
  shortName: "Caro Sáez",
  tagline: "Joyas que te acompañan en todas tus historias.",
  description:
    "Joyas elegantes y atemporales en plata 925 y acero quirúrgico hipoalergénico, pensadas para mujeres reales. Con caja de regalo y envíos a todo Chile.",
  message: "Más que joyas, pequeños recordatorios de lo increíble que eres.",
  promise: "Que cada joya te recuerde tu propia luz.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://carosaez.cl",
  locale: "es_CL",
  /** Enlace para dejar reseña en la ficha de Google (Business Profile → «Pedir reseñas»). Vacío mientras no exista. */
  googleReviewUrl: process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL ?? "",
  email: "hola@carosaez.cl",
  phone: "+56 9 4412 9635",
  whatsapp: "56944129635",
  instagram: "https://www.instagram.com/carosaez.cl",
  instagramHandle: "@carosaez.cl",
  location: "Santiago, Chile",
  hours: "Lunes a viernes, 10:00 a 19:00",
  year: 2026,
} as const;

export const commerce = {
  currency: "CLP",
  freeShippingThreshold: 40000,
  installments: 3,
  /**
   * Mostrar «N cuotas sin interés» (ficha, carro, checkout, anuncios, FAQ) solo si Transbank tiene activadas
   * las cuotas sin interés del comercio (SI/S2/NC). Apagado el 7-nov-2026: ninguna compra real las ha usado y
   * Merchant Center suspendió la cuenta por información engañosa. Encender solo con la confirmación de Transbank.
   */
  interestFreeInstallments: false,
  returnDays: 30,
  /** Quién paga el envío de vuelta en una devolución: "cliente" o "tienda". Define la frase de la política y `returnFees` del JSON-LD. */
  returnShippingPaidBy: "cliente" as "cliente" | "tienda",
  shippingMethods: [
    {
      id: "estandar",
      name: "Envío estándar",
      description: "3 a 5 días hábiles · zonas extremas, hasta 8",
      price: 3990,
      freeEligible: true,
    },
    {
      // El checkout cobra la tarifa real del transportista según destino; `price` solo se usa si la cotización en línea falla.
      id: "express",
      name: "Envío express",
      description: "24 a 48 horas · Región Metropolitana",
      price: 5990,
      freeEligible: false,
    },
  ],
  /**
   * Medios de pago que el código conoce. Cuáles se OFRECEN lo decide el servidor según su entorno
   * (`@/server/payments/offered`) y llega al cliente por el `CatalogProvider` (`useOfferedPayments`).
   */
  paymentMethods: [
    { id: "webpay", name: "Webpay Plus", description: "Tarjetas de débito y crédito" },
    { id: "mercadopago", name: "Mercado Pago", description: "Tarjetas de crédito, débito y prepago" },
    { id: "transferencia", name: "Transferencia bancaria", description: "Confirmación en 24 horas" },
  ],
  discountCodes: {
    BIENVENIDA10: { percent: 10, label: "10% de bienvenida", firstPurchaseOnly: true },
  } as Record<string, { percent: number; label: string; firstPurchaseOnly?: boolean }>,
} as const;

export type NavLink = {
  label: string;
  href: string;
  /** Marca con estrella (p. ej. Luma). */
  spark?: boolean;
  /** Enlace destacado de una campaña vigente (Black Friday). */
  accent?: boolean;
};

export const mainNav: NavLink[] = [
  { label: "Inicio", href: "/" },
  { label: "Joyas", href: "/joyas" },
  { label: "Colecciones", href: "/colecciones" },
  { label: "Luma", href: "/luma", spark: true },
  { label: "Nosotros", href: "/nosotros" },
  { label: "Contacto", href: "/contacto" },
];

export const footerNav: { title: string; links: NavLink[] }[] = [
  {
    title: "Tienda",
    links: [
      { label: "Todas las joyas", href: "/joyas" },
      { label: "Aros", href: "/joyas/categoria/aros" },
      { label: "Collares", href: "/joyas/categoria/collares" },
      { label: "Pulseras", href: "/joyas/categoria/pulseras" },
      { label: "Anillos", href: "/joyas/categoria/anillos" },
      { label: "Sets de regalo", href: "/joyas/categoria/sets" },
    ],
  },
  {
    title: "Colecciones",
    links: [
      { label: "Esencia", href: "/colecciones/esencia" },
      { label: "Luz", href: "/colecciones/luz" },
      { label: "Momentos", href: "/colecciones/momentos" },
      { label: "Favoritos", href: "/favoritos" },
    ],
  },
  {
    title: "Ayuda",
    links: [
      { label: "Centro de ayuda", href: "/ayuda" },
      { label: "Seguir mi pedido", href: "/seguimiento" },
      { label: "Envíos y cambios", href: "/envios-y-cambios" },
      { label: "Guía de tallas", href: "/guia-de-tallas" },
      { label: "Cuidado de tus joyas", href: "/cuidados" },
      { label: "Guías de regalo y compra", href: "/guias" },
      { label: "Preguntas frecuentes", href: "/preguntas-frecuentes" },
      { label: "Contacto", href: "/contacto" },
      { label: "Vende Caro Sáez", href: "/vendedoras" },
    ],
  },
];

export const legalNav: NavLink[] = [
  { label: "Términos y condiciones", href: "/terminos" },
  { label: "Privacidad", href: "/privacidad" },
];

export function whatsappLink(text?: string) {
  const base = `https://wa.me/${site.whatsapp}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
