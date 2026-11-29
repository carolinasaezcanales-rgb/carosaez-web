/** Textos de medios de pago compartidos por la confirmación, los correos y el admin (isomórfico, sin dependencias). */

const mercadoPagoTypes: Record<string, string> = {
  credit_card: "Tarjeta de crédito",
  debit_card: "Tarjeta de débito",
  prepaid_card: "Tarjeta de prepago",
  account_money: "Dinero en cuenta de Mercado Pago",
};

/** Tipo de medio con que se pagó en Mercado Pago (`payment_type_id`), o `undefined` si no lo conocemos. */
export const mercadoPagoTypeLabel = (paymentType: string | undefined): string | undefined => (paymentType ? mercadoPagoTypes[paymentType] : undefined);

/** «Tarjeta de crédito · •••• 1234 · 3 cuotas» para un pago de Mercado Pago (lo que haya). */
export function mercadoPagoDetail(payment: { paymentType?: string; cardLast4?: string; installments?: number }, dots = "••••"): string | undefined {
  const parts = [
    mercadoPagoTypeLabel(payment.paymentType),
    payment.cardLast4 ? `${dots} ${payment.cardLast4}` : undefined,
    payment.installments && payment.installments > 1 ? `${payment.installments} cuotas` : undefined,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}
