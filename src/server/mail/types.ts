import type { Order } from "@/server/types";

/** Plantilla renderizada: lista para SES (HTML + texto plano). */
export type RenderedMail = { subject: string; html: string; text: string };

/** Contexto opcional de render (destinatario, para armar el enlace de baja). */
export type RenderContext = { to?: string };

export type MailOptions = {
  /** Reply-To distinto del configurado (p. ej. el correo de la clienta en el aviso de contacto). */
  replyTo?: string;
  /** Etiquetas para el conjunto de configuración / mail-log (campaignId, orderNumber…). */
  tags?: Record<string, string>;
  /** Id de campaña (solo newsletter_campaign): se guarda en el log. */
  campaignId?: string;
  /** Prefijo del asunto (p. ej. "[Prueba] ") para envíos de prueba. */
  subjectPrefix?: string;
  /** Archivos adjuntos (p. ej. el certificado de retiro en PDF). */
  attachments?: { filename: string; content: Uint8Array; contentType: string }[];
  /** Forzar envío aunque el entorno sea local y el destinatario no esté en la lista (nunca usar en producción). */
  skipAllowlist?: boolean;
};

export type SendResult = { ok: boolean; id?: string; error?: string; blocked?: boolean };

/* ——— Datos de cada plantilla ——— */

/** Aviso interno de envíos (etiqueta lista, incidencia, certificado cerrado…). Una sola plantilla genérica. */
export type AdminShippingNoticeData = {
  subject: string;
  eyebrow?: string;
  headline: string;
  message?: string;
  details?: { label: string; value: string }[];
  /** Botones (URL absoluta o ruta del sitio). */
  actions?: { label: string; href: string; variant?: "primary" | "outline" }[];
};
export type OtpData = { code: string; name?: string; minutes?: number };
export type WelcomeData = { name?: string };
export type OrderMailData = {
  order: Order;
  /** Plazo de entrega legible ("3 a 5 días hábiles"). */
  etaText?: string;
  /** Enlace a "Ver mi pedido"; por defecto /cuenta/pedidos/<número>. */
  orderUrl?: string;
};
export type NewsletterWelcomeData = { code?: string; percent?: number; email?: string };

/** Recordatorio de bolsa abandonada (marketing). Los precios ya vienen recalculados desde el catálogo. */
export type CartRecoveryData = {
  name?: string;
  /** Hasta 3 productos se muestran; el resto se resume en «y N más». */
  items: { slug: string; name: string; option?: string; quantity: number; unitPrice: number; image?: string }[];
  /** 1 = primer aviso (2 h), 2 = segundo aviso (48 h). */
  reminder?: 1 | 2;
  /** Solo si la clienta aún no ha comprado: recuerda el código de bienvenida. */
  code?: string;
  percent?: number;
  email?: string;
};

export type ProductBlockItem = {
  name: string;
  price: number;
  compareAtPrice?: number;
  /** URL absoluta o ruta pública (/mail/…, /media/…). */
  image?: string;
  href?: string;
  subtitle?: string;
};

export type CampaignBlock =
  | { type: "text"; heading?: string; body: string; align?: "left" | "center" }
  | { type: "image"; src: string; alt?: string; href?: string }
  | { type: "button"; label: string; href: string; variant?: "primary" | "gold" | "outline" }
  | { type: "products"; title?: string; items: ProductBlockItem[] }
  | { type: "divider" };

export type CampaignContent = {
  subject: string;
  preheader?: string;
  eyebrow?: string;
  headline?: string;
  blocks: CampaignBlock[];
};

export type ContactReceivedData = {
  name: string;
  reasonLabel?: string;
  message: string;
  ticket?: string;
  order?: string;
};
export type ContactAdminData = ContactReceivedData & { email: string; phone?: string };

/* ——— Centro de ayuda (tickets) ——— */
export type TicketOpenedData = { name: string; number: string; topicLabel: string; message: string; link: string; orderNumber?: string };
export type TicketReplyData = { name: string; number: string; body: string; link: string; resolved?: boolean };
export type TicketResolvedData = { name: string; number: string; link: string };
export type TicketLinkData = { name: string; number: string; link: string; statusLabel: string };
export type TicketAdminData = {
  number: string;
  name: string;
  email: string;
  phone?: string;
  topicLabel: string;
  orderNumber?: string;
  body: string;
  adminLink: string;
  event: "nueva" | "respuesta" | "calificacion";
  channel: string;
  pagePath?: string;
  rating?: number;
};

export type LowStockItem = { slug: string; name: string; stock: number; option?: string };
export type AdminLowStockData = { items: LowStockItem[]; threshold?: number };
