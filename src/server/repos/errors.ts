/** Errores de dominio de los repositorios. Los consumidores pueden distinguirlos con `instanceof`. */

export class RepoError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "RepoError";
    this.code = code;
  }
}

export class NotFoundError extends RepoError {
  constructor(what: string) {
    super(`${what} no existe.`, "not_found");
    this.name = "NotFoundError";
  }
}

export class InvalidTransitionError extends RepoError {
  readonly from: string;
  readonly to: string;
  constructor(from: string, to: string) {
    super(`Transición de estado no permitida: ${from} → ${to}.`, "invalid_transition");
    this.name = "InvalidTransitionError";
    this.from = from;
    this.to = to;
  }
}

export type StockShortage = { slug: string; option?: string; requested: number; available: number };

export class OutOfStockError extends RepoError {
  readonly shortages: StockShortage[];
  constructor(shortages: StockShortage[]) {
    super(
      `Sin stock suficiente: ${shortages.map((s) => `${s.slug}${s.option ? ` (${s.option})` : ""}`).join(", ")}.`,
      "out_of_stock",
    );
    this.name = "OutOfStockError";
    this.shortages = shortages;
  }
}

export class InsufficientStockError extends RepoError {
  constructor(slug: string, option: string) {
    super(`El stock de ${slug} (${option}) no puede quedar bajo cero.`, "insufficient_stock");
    this.name = "InsufficientStockError";
  }
}

export class ValidationError extends RepoError {
  constructor(message: string) {
    super(message, "validation");
    this.name = "ValidationError";
  }
}
