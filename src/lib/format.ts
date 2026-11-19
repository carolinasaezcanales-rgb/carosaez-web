const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

/** Formatea un monto en pesos chilenos: 24990 → "$24.990". */
export function formatPrice(amount: number) {
  return clp.format(amount);
}

/** Valor de cada cuota sin interés, redondeado hacia arriba. */
export function installment(amount: number, installments = 3) {
  return Math.ceil(amount / installments);
}

export function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}
