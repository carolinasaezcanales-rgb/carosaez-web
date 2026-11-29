import type { MailKind } from "@/server/types";
import { adminLowStock, adminNewOrder, adminShippingNotice } from "./templates/admin";
import { adminOtp, otp, welcome } from "./templates/account";
import { contactAdmin, contactReceived } from "./templates/contact";
import { sellerCommissionAvailable, sellerSale } from "./templates/seller-sale";
import { sellerOtp, sellerWelcome, sellerWithdrawalPaid } from "./templates/sellers";
import { cartRecovery, newsletterCampaign, newsletterWelcome } from "./templates/marketing";
import { orderConfirmation, orderDelivered, orderShipped } from "./templates/orders";
import { ticketAdmin, ticketLink, ticketOpened, ticketReply, ticketResolved } from "./templates/support";
import type { OrderMailData, RenderContext, RenderedMail } from "./types";

/** Plantillas disponibles, en el orden en que se muestran en /dev/correos y en el admin. */
export const mailKinds: { kind: MailKind; label: string; audience: "cliente" | "interno" | "marketing"; description: string }[] = [
  { kind: "otp", label: "Código de acceso", audience: "cliente", description: "Código de 6 dígitos para entrar a la cuenta (vence en 10 min)." },
  { kind: "admin_otp", label: "Código del panel", audience: "interno", description: "Código de 8 dígitos para entrar a la administración (vence en 10 min)." },
  { kind: "welcome", label: "Bienvenida a la cuenta", audience: "cliente", description: "Se envía al verificar el primer código." },
  { kind: "order_confirmation", label: "Confirmación de pedido", audience: "cliente", description: "Al pagarse el pedido (o al recibirlo si es transferencia)." },
  { kind: "order_shipped", label: "Pedido despachado", audience: "cliente", description: "Con transportista, seguimiento y botón de rastreo." },
  { kind: "order_delivered", label: "Pedido entregado", audience: "cliente", description: "Cuidados de las joyas y petición de reseña." },
  { kind: "newsletter_welcome", label: "Bienvenida al newsletter", audience: "marketing", description: "Incluye el código BIENVENIDA10 y enlace de baja." },
  { kind: "newsletter_campaign", label: "Campaña de newsletter", audience: "marketing", description: "Plantilla flexible con bloques de texto, imagen, botón y productos." },
  { kind: "cart_recovery", label: "Bolsa abandonada", audience: "marketing", description: "Recordatorio a las 2 h y a las 48 h con hasta 3 joyas de su bolsa; solo a quien aceptó recibir novedades." },
  { kind: "contact_received", label: "Acuse de contacto", audience: "cliente", description: "Confirma a la clienta que recibimos su mensaje." },
  { kind: "contact_admin", label: "Mensaje de contacto (interno)", audience: "interno", description: "Llega a hola@ con Reply-To de la clienta." },
  { kind: "admin_new_order", label: "Nuevo pedido (interno)", audience: "interno", description: "Aviso denso para quien prepara el pedido." },
  { kind: "admin_low_stock", label: "Stock bajo (interno)", audience: "interno", description: "Lista de joyas bajo el umbral de inventario." },
  { kind: "admin_shipping_notice", label: "Envíos (interno)", audience: "interno", description: "Etiqueta lista, incidencias del transportista y cierre del retiro de Chilexpress." },
  { kind: "seller_otp", label: "Código de vendedoras", audience: "cliente", description: "Código de 4 números para entrar al portal de vendedoras (vence en 10 min)." },
  { kind: "seller_welcome", label: "Bienvenida a vendedoras", audience: "cliente", description: "Con su enlace personal y 3 pasos simples." },
  { kind: "seller_withdrawal_paid", label: "Retiro de vendedora pagado", audience: "cliente", description: "Aviso de la transferencia con monto, cuenta y referencia." },
  { kind: "seller_sale", label: "Venta de vendedora", audience: "cliente", description: "«¡Tuviste una venta!» con la comisión ganada; se abona al llegar el pedido." },
  { kind: "seller_commission_available", label: "Comisión disponible", audience: "cliente", description: "Aviso de que la comisión ya se puede retirar (pedido entregado)." },
  { kind: "ticket_opened", label: "Consulta recibida", audience: "cliente", description: "Confirma el número de la consulta (AY-00001) con el enlace para seguirla y responder sin contraseña." },
  { kind: "ticket_reply", label: "Respuesta a una consulta", audience: "cliente", description: "La respuesta de Caro con el enlace al hilo; si cierra la consulta, incluye la calificación." },
  { kind: "ticket_resolved", label: "Consulta resuelta", audience: "cliente", description: "Cierre de la consulta con calificación de una pregunta y opción de reabrir." },
  { kind: "ticket_link", label: "Enlace de seguimiento", audience: "cliente", description: "Reenvía el enlace de una consulta cuando la clienta lo pide." },
  { kind: "ticket_admin", label: "Consulta de clienta (interno)", audience: "interno", description: "Aviso a hola@ de una consulta nueva, una respuesta o una calificación, con enlace al admin." },
];

/** Acepta `{ order }` o el pedido directamente (más cómodo para quien llama). */
function orderData(data: unknown): OrderMailData {
  const d = data as Partial<OrderMailData> & { orderNumber?: string };
  if (d && typeof d === "object" && "order" in d && d.order) return d as OrderMailData;
  if (d && typeof d === "object" && d.orderNumber) return { order: d as unknown as OrderMailData["order"] };
  throw new Error("Plantilla de pedido: falta `order`");
}

/**
 * Renderiza una plantilla a { subject, html, text }. `ctx.to` (o `data.email`) permite armar el enlace
 * de baja personalizado en los correos de marketing. No toca la red ni la base de datos.
 */
export function renderMail(kind: MailKind, data: unknown, ctx: RenderContext = {}): RenderedMail {
  const d = (data ?? {}) as never;
  switch (kind) {
    case "otp":
      return otp(d);
    case "admin_otp":
      return adminOtp(d);
    case "welcome":
      return welcome(d);
    case "order_confirmation":
      return orderConfirmation(orderData(data));
    case "order_shipped":
      return orderShipped(orderData(data));
    case "order_delivered":
      return orderDelivered(orderData(data));
    case "ticket_opened":
      return ticketOpened(d);
    case "ticket_reply":
      return ticketReply(d);
    case "ticket_resolved":
      return ticketResolved(d);
    case "ticket_link":
      return ticketLink(d);
    case "ticket_admin":
      return ticketAdmin(d);
    case "newsletter_welcome":
      return newsletterWelcome(d, ctx);
    case "newsletter_campaign":
      return newsletterCampaign(d, ctx);
    case "cart_recovery":
      return cartRecovery(d, ctx);
    case "contact_received":
      return contactReceived(d);
    case "contact_admin":
      return contactAdmin(d);
    case "admin_new_order":
      return adminNewOrder(orderData(data));
    case "admin_low_stock":
      return adminLowStock(d);
    case "admin_shipping_notice":
      return adminShippingNotice(d);
    case "seller_otp":
      return sellerOtp(d);
    case "seller_welcome":
      return sellerWelcome(d);
    case "seller_withdrawal_paid":
      return sellerWithdrawalPaid(d);
    case "seller_sale":
      return sellerSale(d);
    case "seller_commission_available":
      return sellerCommissionAvailable(d);
    default:
      throw new Error(`Plantilla de correo desconocida: ${String(kind)}`);
  }
}
