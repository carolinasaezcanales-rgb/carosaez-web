/** Tipos seguros para el cliente del portal de vendedoras (sin tokens ni datos internos). */
import type { Seller, SellerBankAccount, SellerStatus } from "@/server/types";

export type SellerOtpRequestResult =
  | {
      ok: true;
      /** Segundos antes de poder pedir otro código. */
      resendIn: number;
      /** Texto listo para mostrar: "Te enviamos un código de 4 números a tu correo". */
      message: string;
      /** SOLO desarrollo local sin Cognito: el código, para probar sin leer el correo. Nunca viene en producción. */
      devCode?: string;
    }
  | { ok: false; code: "invalid_email" | "not_found" | "suspended" | "rate_limited" | "throttled" | "unavailable"; message: string; retryAfter?: number };

export type SellerOtpVerifyResult =
  | { ok: true; email: string; slug: string; name: string; status: SellerStatus; /** true si con este código la cuenta quedó activa (primera vez). */ activated: boolean }
  | {
      ok: false;
      code: "invalid_format" | "invalid_code" | "expired" | "locked" | "suspended" | "not_found" | "rate_limited" | "unavailable";
      message: string;
      attemptsLeft?: number;
      retryAfter?: number;
    };

export type SellerActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; message: string; code?: string; errors?: Record<string, string> };

export type SellerBankAccountView = Omit<SellerBankAccount, "accountNumber"> & { accountNumberMasked: string };

/** Vendedora lista para enviar al navegador. */
export type SellerProfile = Omit<Seller, "cognitoSub" | "notes" | "bankAccounts"> & {
  bankAccounts: SellerBankAccountView[];
  /** Enlace personal para compartir: https://carosaez.cl/r/<slug>. */
  link: string;
};

export type RegisterSellerInput = {
  name: string;
  email: string;
  phone: string;
  city: string;
  region: string;
  rut?: string;
  inviteToken: string;
};

export type RegisterSellerData = { email: string; resendIn: number; message: string; devCode?: string };
export type CompleteSignupData = { slug: string; name: string; link: string };
