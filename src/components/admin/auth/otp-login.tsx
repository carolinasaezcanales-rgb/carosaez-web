"use client";

import { Loader2, MailCheck } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { requestAdminOtp, verifyAdminOtp } from "@/server/auth/admin-actions";
import type { AuthState } from "@/server/auth/admin-types";

async function dispatch(prev: AuthState, formData: FormData): Promise<AuthState> {
  const nav = formData.get("nav");
  if (nav === "restart") return { step: "otp_email", email: String(formData.get("email") ?? "") };
  if (nav === "resend") return requestAdminOtp(prev, formData);
  return formData.get("intent") === "otp_code" ? verifyAdminOtp(prev, formData) : requestAdminOtp(prev, formData);
}

/**
 * Ingreso al panel con código por correo: 1) correo → 2) código de 8 dígitos. Sin contraseña.
 * El servidor responde igual para cualquier correo; solo los autorizados reciben el código.
 */
export function OtpLogin({ next }: { next: string }) {
  const [state, action, pending] = useActionState(dispatch, { step: "otp_email" } as AuthState);
  const email = state.email ?? "";
  const onCode = state.step === "otp_code";

  return (
    <form action={action} className="space-y-5" key={state.step} noValidate>
      <input type="hidden" name="intent" value={onCode ? "otp_code" : "otp_email"} />
      <input type="hidden" name="next" value={next} />
      {state.error && (
        <p role="alert" className="rounded-[2px] border border-[color-mix(in_oklab,var(--adm-bad)_35%,transparent)] bg-[color-mix(in_oklab,var(--adm-bad)_8%,transparent)] px-3.5 py-2.5 text-[0.8125rem] text-ink">
          {state.error}
        </p>
      )}
      {state.info && (
        <p role="status" className="rounded-[2px] border border-[color-mix(in_oklab,var(--adm-ok)_35%,transparent)] bg-[color-mix(in_oklab,var(--adm-ok)_8%,transparent)] px-3.5 py-2.5 text-[0.8125rem] text-ink">
          {state.info}
        </p>
      )}

      {!onCode && (
        <>
          <Field label="Correo" htmlFor="email" hint="Te enviamos un código para entrar. Sin contraseñas.">
            <Input id="email" name="email" type="email" inputMode="email" autoComplete="username" required defaultValue={email} autoFocus />
          </Field>
          <Button type="submit" size="md" className="w-full" disabled={pending} aria-disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Enviarme un código
          </Button>
        </>
      )}

      {onCode && (
        <>
          <input type="hidden" name="email" value={email} />
          <p className="flex items-start gap-2.5 text-[0.8125rem] leading-relaxed text-taupe">
            <MailCheck className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.3} />
            <span>
              Si <strong className="font-medium break-all text-ink">{email}</strong> tiene acceso, le enviamos un código de 8 dígitos.
              Vence en 10 minutos. Revisa también la carpeta de spam.
            </span>
          </p>
          <Field label="Código" htmlFor="code">
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]*"
              maxLength={9}
              required
              autoFocus
              placeholder="0000 0000"
              className="text-center text-[1.25rem] tracking-[0.3em] tabular-nums"
            />
          </Field>
          <Button type="submit" size="md" className="w-full" disabled={pending} aria-disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Ingresar
          </Button>
          <div className="flex items-center justify-between text-[0.75rem] text-taupe">
            <button type="submit" name="nav" value="resend" formNoValidate disabled={pending} className="underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">
              Enviar otro código
            </button>
            <button type="submit" name="nav" value="restart" formNoValidate disabled={pending} className="underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">
              Usar otro correo
            </button>
          </div>
          <p className="text-center text-[0.6875rem] text-taupe/80">Tu sesión quedará abierta 30 días en este dispositivo.</p>
        </>
      )}
    </form>
  );
}
