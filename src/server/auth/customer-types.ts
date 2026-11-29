/** Tipos seguros para el cliente (sin tokens ni datos internos). */
export type SavedAddress = {
  id: string;
  label?: string;
  region: string;
  comuna: string;
  address: string;
  apartment?: string;
  notes?: string;
  default?: boolean;
};

export type CustomerProfile = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  rut: string;
  addresses: SavedAddress[];
  marketingOptIn: boolean;
  memberSince?: string;
};

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; message: string; errors?: Record<string, string> };

/** Sesión verificada de la compradora. `sub` solo existe en cuentas que vienen de Cognito. */
export type CustomerSession = { email: string; sub?: string };

export type OtpRequestResult =
  | { ok: true; resendIn: number }
  | { ok: false; code: "invalid_email" | "rate_limited" | "throttled" | "unavailable"; message: string; retryAfter?: number };

export type OtpVerifyResult =
  | { ok: true; email: string; isNew: boolean }
  | {
      ok: false;
      code: "invalid_format" | "invalid_code" | "expired" | "locked" | "rate_limited" | "unavailable";
      message: string;
      attemptsLeft?: number;
      retryAfter?: number;
    };
