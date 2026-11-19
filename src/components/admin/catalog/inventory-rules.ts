export const STOCK_REASONS = [
  "Reposición",
  "Venta en local o feria",
  "Merma o daño",
  "Corrección de conteo",
  "Devolución",
  "Otro",
] as const;
export type StockReason = (typeof STOCK_REASONS)[number];
