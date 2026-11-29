import type { Order } from "@/server/types";
import type { PublicShipment } from "@/server/shipping/public-status";

/** Lo mínimo del pedido que se envía al navegador (sin tokens, sesión de pago, notas internas ni línea de tiempo). */
export type PublicOrder = {
  orderNumber: string;
  status: Order["status"];
  customer: { firstName: string; lastName: string; email: string; phone: string };
  address: Order["address"];
  lines: Order["lines"];
  subtotal: number;
  discount?: Order["discount"];
  shippingPrice: number;
  total: number;
  giftMessage?: string;
  shipment: { carrier: Order["shipment"]["carrier"]; serviceCode: string; serviceName: string };
  /** Estado amable del envío (sin datos de pruebas ni simulaciones). */
  fulfillment?: Pick<PublicShipment, "stage" | "headline" | "text" | "carrierName" | "trackingNumber" | "trackingUrl">;
  payment: {
    provider: Order["payment"]["provider"];
    authorizationCode?: string;
    cardLast4?: string;
    paymentTypeCode?: string;
    installments?: number;
    transactionDate?: string;
    /** Mercado Pago: N.º de operación y tipo de medio (`credit_card`, `debit_card`, `prepaid_card`, `account_money`). */
    paymentId?: string;
    paymentType?: string;
  };
};

export function toPublicOrder(order: Order, fulfillment?: PublicShipment | null): PublicOrder {
  const { customer, payment, shipment } = order;
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    customer: { firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone },
    address: order.address,
    lines: order.lines.map((line) => ({ ...line, image: undefined })),
    subtotal: order.subtotal,
    discount: order.discount,
    shippingPrice: order.shippingPrice,
    total: order.total,
    giftMessage: order.giftMessage,
    shipment: { carrier: shipment.carrier, serviceCode: shipment.serviceCode, serviceName: shipment.serviceName },
    fulfillment: fulfillment
      ? { stage: fulfillment.stage, headline: fulfillment.headline, text: fulfillment.text, carrierName: fulfillment.carrierName, trackingNumber: fulfillment.trackingNumber, trackingUrl: fulfillment.trackingUrl }
      : undefined,
    payment: {
      provider: payment.provider,
      authorizationCode: payment.authorizationCode,
      cardLast4: payment.cardLast4,
      paymentTypeCode: payment.paymentTypeCode,
      installments: payment.installments,
      transactionDate: payment.transactionDate,
      paymentId: payment.paymentId,
      paymentType: payment.paymentType,
    },
  };
}
