export type AuthStep = "login" | "new_password" | "totp" | "forgot" | "reset" | /* ingreso con código por correo */ "otp_email" | "otp_code";

export type AuthState = {
  step: AuthStep;
  error?: string;
  info?: string;
  email?: string;
};

export type AccountState = {
  ok?: boolean;
  error?: string;
  message?: string;
  /** Alta de TOTP: secreto y URI otpauth para la app autenticadora. */
  totp?: { secret: string; uri: string };
};
