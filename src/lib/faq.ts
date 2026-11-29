/**
 * Centro de ayuda de Caro Sáez Joyas: políticas y preguntas frecuentes.
 *
 * Contenido isomórfico (servidor y cliente). Montos, plazos y medios de pago se
 * leen de `commerce` (@/lib/site) para que los números coincidan en todo el
 * sitio. En las respuestas, `[texto](/ruta)` se convierte en un enlace.
 * Textos de ejemplo editables: revísalos antes de publicar.
 */
import { formatPrice } from "@/lib/format";
import { commerce, site } from "@/lib/site";

/** Políticas de servicio que aún no viven en `commerce`. */
export const policy = {
  /** Tiempo de preparación de un pedido antes del despacho. */
  preparation: "1 a 2 días hábiles",
  /** Plazo máximo del envío estándar a zonas extremas, en días hábiles (en el resto de Chile rige el de `commerce`). */
  extremeZonesMaxDays: 8,
  /** Plazo de respuesta a mensajes y solicitudes. */
  responseTime: "24 horas hábiles",
  /** Garantía legal ante defectos de fabricación (Ley 19.496). */
  warrantyMonths: 6,
  /** Derecho a retracto en compras a distancia (art. 3 bis, Ley 19.496). */
  withdrawalDays: 10,
  /** Plazo de reembolso una vez aprobada una devolución. */
  refundTime: "5 a 10 días hábiles",
} as const;

/** Costo del envío de vuelta en una devolución: la misma frase en la página de envíos y en las preguntas frecuentes. */
export const returnShippingNote =
  commerce.returnShippingPaidBy === "tienda"
    ? "El envío de vuelta corre por nuestra cuenta: te enviamos una etiqueta prepagada."
    : "El envío de vuelta corre por tu cuenta, salvo que la joya tenga un defecto de fabricación; en ese caso el costo lo cubre la tienda.";

export type FaqItem = {
  id: string;
  question: string;
  /** Párrafos de la respuesta. Admiten enlaces `[texto](/ruta)`. */
  answer: string[];
};

export type FaqGroup = {
  id: string;
  title: string;
  description: string;
  items: FaqItem[];
};

// ——— Valores de comercio ———

function shippingMethod(id: string) {
  return commerce.shippingMethods.find((method) => method.id === id);
}

const standard = shippingMethod("estandar");
const express = shippingMethod("express");

const freeShipping = formatPrice(commerce.freeShippingThreshold);
const standardPrice = formatPrice(standard?.price ?? 0);
const standardDays = standard?.description.split(" · ")[0] ?? "3 a 5 días hábiles";
const expressDays = express?.description.split(" · ")[0] ?? "24 a 48 horas";

/** El envío express se cotiza según el destino: nunca se publica un precio fijo. */
export const expressPriceNote = "Precio según destino: lo ves al pagar";

/**
 * Pasarelas con tarjeta que la tienda puede usar («Webpay Plus o Mercado Pago»). Cuál se ofrece en cada momento lo
 * decide el servidor según sus credenciales (`@/server/payments/offered`); estos textos son fijos (se generan sin
 * ese dato), por eso las nombran como alternativas y no afirman cuál está activa.
 */
export const paymentGatewayNames = new Intl.ListFormat("es", { style: "long", type: "disjunction" }).format(
  commerce.paymentMethods.filter((method) => method.id !== "transferencia").map((method) => method.name),
);
const [welcomeCode, welcomeDiscount] = Object.entries(commerce.discountCodes)[0] ?? [];
const returnDays = commerce.returnDays;
const installments = commerce.installments;

export const faqGroups: FaqGroup[] = [
  {
    id: "pedidos-y-pagos",
    title: "Pedidos y pagos",
    description: "Medios de pago y confirmación de tu compra.",
    items: [
      {
        id: "medios-de-pago",
        question: "¿Qué medios de pago aceptan?",
        answer: [
          `Pagas con tus tarjetas de débito, crédito o prepago, de forma segura, a través de ${paymentGatewayNames}: al finalizar tu compra verás el medio disponible. No recibimos transferencias ni pagos en efectivo.`,
        ],
      },
      ...(commerce.interestFreeInstallments
        ? [
            {
              id: "cuotas-sin-interes",
              question: "¿Puedo pagar en cuotas sin interés?",
              answer: [
                `Sí. Puedes pagar en hasta ${installments} cuotas sin interés con tarjetas de crédito a través de Webpay Plus. Verás el valor de cada cuota en la ficha de cada joya y al finalizar tu compra.`,
              ],
            },
          ]
        : []),
      {
        id: "compra-segura",
        question: "¿Es seguro comprar en la tienda online?",
        answer: [
          `Sí. Los pagos se procesan directamente en la plataforma de pago (${paymentGatewayNames}), con sus propios estándares de seguridad: nunca vemos ni guardamos los datos de tu tarjeta. Todo el sitio funciona con conexión cifrada.`,
          "Puedes revisar cómo cuidamos tu información en nuestra [política de privacidad](/privacidad).",
        ],
      },
      {
        id: "confirmacion-del-pedido",
        question: "¿Cómo sé que mi pedido fue confirmado?",
        answer: [
          "Apenas se aprueba tu pago te enviamos un correo con el detalle y el número de tu pedido. Si no lo ves en tu bandeja de entrada, revisa la carpeta de spam o promociones.",
        ],
      },
      {
        id: "modificar-pedido",
        question: "¿Puedo modificar o cancelar mi pedido?",
        answer: [
          `Sí, mientras no haya sido despachado. Escríbenos lo antes posible por [WhatsApp o correo](/contacto) con tu número de pedido y lo ajustamos contigo. Preparamos los pedidos en ${policy.preparation}, así que mientras antes nos avises, mejor.`,
        ],
      },
      {
        id: "descuento-primera-compra",
        question: "¿Tienen descuento para la primera compra?",
        answer: [
          welcomeCode && welcomeDiscount
            ? `Sí. Al suscribirte a nuestra comunidad recibes un ${welcomeDiscount.percent}% de descuento para tu primera compra con el código ${welcomeCode}. Los códigos no son acumulables con otras promociones.`
            : "Sí. Suscríbete a nuestra comunidad al final de la página y recibirás un beneficio de bienvenida para tu primera compra.",
        ],
      },
    ],
  },
  {
    id: "envios",
    title: "Envíos",
    description: "Costos, plazos y seguimiento de tu pedido.",
    items: [
      {
        id: "envios-a-todo-chile",
        question: "¿Hacen envíos a todo Chile?",
        answer: [
          `Sí, despachamos a todas las regiones de Chile. El ${standard?.name.toLowerCase() ?? "envío estándar"} cuesta ${standardPrice} y llega en ${standardDays} en la mayor parte de Chile; en zonas extremas puede tardar hasta ${policy.extremeZonesMaxDays} días hábiles.`,
          ...(express
            ? [
                `En la Región Metropolitana también tienes ${express.name.toLowerCase()}, en ${expressDays}. Su precio depende del destino y lo verás al finalizar tu compra.`,
              ]
            : []),
          "Revisa todos los detalles en [envíos y cambios](/envios-y-cambios).",
        ],
      },
      {
        id: "envio-gratis",
        question: "¿Cuándo el envío es gratis?",
        answer: [
          `El envío estándar es gratis en compras sobre ${freeShipping}, a cualquier lugar de Chile. En tu bolsa de compras verás cuánto te falta para alcanzarlo.`,
        ],
      },
      {
        id: "plazos-de-entrega",
        question: "¿Cuánto demora en llegar mi pedido?",
        answer: [
          `Preparamos y empacamos cada pedido a mano en ${policy.preparation}. Desde el despacho, el envío estándar tarda ${standardDays} en la mayor parte de Chile y hasta ${policy.extremeZonesMaxDays} días hábiles en zonas extremas${express ? `; el express, ${expressDays} en la Región Metropolitana` : ""}. En fechas especiales, como Navidad o el Día de la Madre, los plazos pueden extenderse un poco.`,
        ],
      },
      {
        id: "seguimiento-del-pedido",
        question: "¿Cómo hago seguimiento de mi pedido?",
        answer: [
          "Cuando despachamos tu pedido te enviamos un correo con el número de seguimiento y el enlace del courier para que sepas en todo momento dónde está.",
          "¿Tienes dudas sobre una entrega? [Escríbenos](/contacto) con tu número de pedido y lo revisamos.",
        ],
      },
      {
        id: "enviar-a-otra-persona",
        question: "¿Puedo enviar el pedido directamente a otra persona?",
        answer: [
          "¡Claro! Ingresa la dirección de quien lo recibe al finalizar tu compra. El paquete no incluye precios: la boleta te llega a ti por correo.",
        ],
      },
    ],
  },
  {
    id: "cambios-y-devoluciones",
    title: "Cambios y devoluciones",
    description: "Plazos, condiciones y garantía de tus joyas.",
    items: [
      {
        id: "plazo-de-cambio",
        question: "¿Puedo cambiar una joya?",
        answer: [
          `Sí. Tienes ${returnDays} días desde que recibes tu pedido para cambiarla por otra joya. Debe estar sin uso, en perfecto estado y con su empaque original.`,
          "La excepción son los aros: por higiene, solo se cambian si presentan un defecto de fabricación.",
        ],
      },
      {
        id: "cambio-de-aros",
        question: "¿Puedo cambiar unos aros?",
        answer: [
          "Por higiene, los aros solo se pueden cambiar si presentan un defecto de fabricación. Te recomendamos revisar bien el modelo y el tamaño antes de comprarlos; si tienes dudas, te ayudamos a elegir por WhatsApp.",
        ],
      },
      {
        id: "solicitar-cambio",
        question: "¿Cómo solicito un cambio?",
        answer: [
          "Escríbenos por [WhatsApp o correo](/contacto) con tu número de pedido y la joya que quieres cambiar. Te enviamos las instrucciones y, cuando recibimos y revisamos la pieza, despachamos la nueva.",
        ],
      },
      {
        id: "devoluciones",
        question: "¿Puedo devolver mi compra?",
        answer: [
          `Sí. Puedes ejercer tu derecho a retracto dentro de ${policy.withdrawalDays} días desde que recibes tu pedido, con la joya sin uso y en su empaque original, como establece la Ley 19.496. Una vez revisada, reembolsamos el monto al mismo medio de pago en ${policy.refundTime}.`,
          returnShippingNote,
        ],
      },
      {
        id: "garantia",
        question: "¿Qué cubre la garantía?",
        answer: [
          `Todas nuestras joyas tienen ${policy.warrantyMonths} meses de garantía ante defectos de fabricación, como cierres, soldaduras o engastes defectuosos. No cubre el desgaste natural por uso, golpes, roces ni el contacto con químicos.`,
          "Conoce cómo cuidarlas en nuestra [guía de cuidados](/cuidados).",
        ],
      },
    ],
  },
  {
    id: "materiales-y-cuidados",
    title: "Materiales y cuidados",
    description: "Qué hay detrás de cada joya y cómo mantener su brillo.",
    items: [
      {
        id: "hipoalergenicas",
        question: "¿Las joyas son hipoalergénicas?",
        answer: [
          "Las de acero quirúrgico 316L, sí: es un acero de grado médico con una liberación de níquel mínima. Las piezas de plata 925 con baño de oro 18k no las ofrecemos como hipoalergénicas. Cada ficha indica el material de la joya.",
          "Si tienes una alergia severa, escríbenos antes de comprar y te recomendamos la pieza más adecuada para ti.",
        ],
      },
      {
        id: "diferencia-entre-materiales",
        question: "¿Qué diferencia hay entre plata 925, baño de oro 18k y acero quirúrgico?",
        answer: [
          "La plata 925 es plata de ley: 92,5% plata pura. Nuestras piezas de plata 925 llevan un baño de oro 18k de 5 micras, que puede ser de oro amarillo (tono dorado) o de oro blanco (tono plateado), según la pieza. Cada ficha indica cuál tiene.",
          "El acero quirúrgico 316L es hipoalergénico, muy resistente y no se oxida. También lleva baño de oro 18k de 5 micras, amarillo o blanco según la pieza, que dura más si lo cuidas de perfumes, cremas y cloro. Es ideal para joyas de uso diario.",
        ],
      },
      {
        id: "pierden-el-color",
        question: "¿Las joyas se oscurecen o pierden el color?",
        answer: [
          "Con los cuidados adecuados, mantienen su brillo durante años. Todas nuestras joyas llevan baño de oro 18k, que dura mucho más si lo mantienes lejos de perfumes, cremas y cloro. No uses paños ni líquidos para limpiar plata: pueden retirar el baño. Un paño suave y seco basta.",
          "El acero quirúrgico con baño de oro 18k es el más resistente: el acero no se oxida y, con los cuidados de la guía, el baño mantiene su brillo por mucho tiempo.",
        ],
      },
      {
        id: "mojar-las-joyas",
        question: "¿Puedo ducharme o bañarme con mis joyas?",
        answer: [
          "Las joyas de acero quirúrgico resisten el agua y el sudor, así que puedes usarlas todos los días. Aun así, te recomendamos sacártelas en la piscina y el mar, porque el cloro y la sal desgastan cualquier terminación.",
          "Las joyas de plata 925 y baño de oro duran más si te las quitas para ducharte, nadar o hacer deporte.",
        ],
      },
      {
        id: "limpieza",
        question: "¿Cómo limpio mis joyas?",
        answer: [
          "En general basta con un paño suave y seco después de usarlas. Para una limpieza más profunda, agua tibia con jabón neutro y un buen secado. Encuentra los detalles para cada material en nuestra [guía de cuidados](/cuidados).",
        ],
      },
      {
        id: "largos-y-tamanos",
        question: "¿Cómo elijo el largo de un collar o el tamaño de unos aros?",
        answer: [
          "Cada ficha indica la medida aproximada de la joya. En nuestra [guía de tallas](/guia-de-tallas) puedes ver dónde cae cada largo de collar y comparar el tamaño de todos nuestros aros.",
        ],
      },
    ],
  },
  {
    id: "regalos",
    title: "Regalos",
    description: "Empaque, tarjetas y sets listos para regalar.",
    items: [
      {
        id: "listas-para-regalar",
        question: "¿Las joyas vienen listas para regalar?",
        answer: [
          "Sí. Cada pedido llega en nuestra caja firma de regalo. No necesitas pedirla: está incluida en todos los pedidos.",
        ],
      },
      {
        id: "tarjeta-con-mensaje",
        question: "¿Puedo incluir una tarjeta con un mensaje?",
        answer: [
          "Sí. Escribe tu mensaje en el campo «Tarjeta de regalo» de tu bolsa o al finalizar tu compra, y lo incluimos en una tarjeta dentro de la caja.",
        ],
      },
      {
        id: "precio-en-el-paquete",
        question: "¿El paquete incluye el precio?",
        answer: [
          "No. Ni la caja ni el paquete muestran precios. La boleta se envía solo a tu correo, para que la sorpresa quede intacta.",
        ],
      },
      {
        id: "cambio-de-un-regalo",
        question: "¿Se puede cambiar un regalo?",
        answer: [
          `Quien lo recibe puede cambiarlo dentro de ${returnDays} días desde la entrega, sin uso y con su empaque original, usando el número de pedido. Recuerda que, por higiene, los aros solo se cambian por defectos de fabricación.`,
        ],
      },
      {
        id: "sets-de-regalo",
        question: "¿Tienen sets para regalar?",
        answer: [
          "Sí. En nuestra [colección Momentos](/colecciones/momentos) y en [kits de aros](/joyas/categoria/sets) encontrarás combinaciones pensadas para celebrar, presentadas en nuestra caja firma.",
        ],
      },
      {
        id: "pedidos-corporativos",
        question: "¿Hacen pedidos corporativos o para eventos?",
        answer: [
          `Sí. Preparamos regalos para equipos, clientas y celebraciones. Cuéntanos qué necesitas a través de nuestro [formulario de contacto](/contacto), eligiendo "Pedidos corporativos", o escríbenos a ${site.email}.`,
        ],
      },
    ],
  },
];

export function getFaqItem(id: string) {
  for (const group of faqGroups) {
    const item = group.items.find((entry) => entry.id === id);
    if (item) return { group, item };
  }
  return undefined;
}

/** Texto plano de una respuesta (sin marcas de enlace), para JSON-LD o búsquedas. */
export function plainAnswer(item: FaqItem) {
  return item.answer.map((paragraph) => paragraph.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1")).join(" ");
}
