"use client";

import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import {
  confirmForgotPassword,
  forgotPassword,
  respondNewPassword,
  signIn,
  verifyTotp,
} from "@/server/auth/admin-actions";
import type { AuthState } from "@/server/auth/admin-types";

async function dispatch(prev: AuthState, formData: FormData): Promise<AuthState> {
  const nav = formData.get("nav");
  if (nav === "forgot") return { step: "forgot", email: String(formData.get("email") ?? "") };
  if (nav === "login") return { step: "login", email: String(formData.get("email") ?? "") };
  switch (formData.get("intent")) {
    case "login":
      return signIn(prev, formData);
    case "new_password":
      return respondNewPassword(prev, formData);
    case "totp":
      return verifyTotp(prev, formData);
    case "forgot":
      return forgotPassword(prev, formData);
    case "reset":
      return confirmForgotPassword(prev, formData);
    default:
      return prev;
  }
}

function Submit({ children, pending }: { children: React.ReactNode; pending: boolean }) {
  return (
    <Button type="submit" size="md" className="w-full" disabled={pending} aria-disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}

function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className="pr-12" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
        className="absolute top-1/2 right-3 -translate-y-1/2 p-1.5 text-taupe transition-colors hover:text-ink"
      >
        {show ? <EyeOff className="size-4" strokeWidth={1.3} /> : <Eye className="size-4" strokeWidth={1.3} />}
      </button>
    </div>
  );
}

export function LoginFlow({ next }: { next: string }) {
  const [state, action, pending] = useActionState(dispatch, { step: "login" } as AuthState);
  const email = state.email ?? "";

  const message = (
    <>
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
    </>
  );

  return (
    <form action={action} className="space-y-5" key={state.step} noValidate>
      <input type="hidden" name="intent" value={state.step === "login" ? "login" : state.step} />
      <input type="hidden" name="next" value={next} />
      {message}

      {state.step === "login" && (
        <>
          <Field label="Correo" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="username" required defaultValue={email} autoFocus />
          </Field>
          <Field label="Contraseña" htmlFor="password">
            <PasswordInput id="password" name="password" autoComplete="current-password" required />
          </Field>
          <Submit pending={pending}>Ingresar</Submit>
          <button
            type="submit"
            name="nav"
            value="forgot"
            formNoValidate
            className="mx-auto block text-[0.75rem] text-taupe underline-offset-4 hover:text-ink hover:underline"
          >
            Olvidé mi contraseña
          </button>
        </>
      )}

      {state.step === "new_password" && (
        <>
          <p className="flex items-start gap-2.5 text-[0.8125rem] text-taupe">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.3} />
            Es tu primer ingreso. Crea una contraseña personal para continuar (mínimo 10 caracteres, con mayúsculas, minúsculas, números y símbolos).
          </p>
          <Field label="Nueva contraseña" htmlFor="password">
            <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={10} autoFocus />
          </Field>
          <Field label="Repite la contraseña" htmlFor="confirm">
            <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={10} />
          </Field>
          <Submit pending={pending}>Guardar y entrar</Submit>
        </>
      )}

      {state.step === "totp" && (
        <>
          <p className="flex items-start gap-2.5 text-[0.8125rem] text-taupe">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.3} />
            Ingresa el código de 6 dígitos de tu app autenticadora.
          </p>
          <Field label="Código" htmlFor="code">
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={7} required autoFocus className="text-center tracking-[0.5em]" />
          </Field>
          <Submit pending={pending}>Verificar</Submit>
        </>
      )}

      {state.step === "forgot" && (
        <>
          <p className="text-[0.8125rem] text-taupe">Te enviaremos un código de verificación al correo de la cuenta.</p>
          <Field label="Correo" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="username" required defaultValue={email} autoFocus />
          </Field>
          <Submit pending={pending}>Enviar código</Submit>
          <button type="submit" name="nav" value="login" formNoValidate className="mx-auto block text-[0.75rem] text-taupe underline-offset-4 hover:text-ink hover:underline">
            Volver a ingresar
          </button>
        </>
      )}

      {state.step === "reset" && (
        <>
          <input type="hidden" name="email" value={email} />
          <Field label="Código recibido" htmlFor="code">
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus className="text-center tracking-[0.5em]" />
          </Field>
          <Field label="Nueva contraseña" htmlFor="password">
            <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={10} />
          </Field>
          <Field label="Repite la contraseña" htmlFor="confirm">
            <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={10} />
          </Field>
          <Submit pending={pending}>Cambiar contraseña</Submit>
          <button type="submit" name="nav" value="login" formNoValidate className="mx-auto block text-[0.75rem] text-taupe underline-offset-4 hover:text-ink hover:underline">
            Volver a ingresar
          </button>
        </>
      )}
    </form>
  );
}
