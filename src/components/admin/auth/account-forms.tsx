"use client";

import { ShieldCheck, ShieldOff } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/admin/ui/badge";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { FormField, FormMessage, SubmitButton, TextInput } from "@/components/admin/ui/fields";
import { changePassword, confirmTotpSetup, disableTotp, startTotpSetup } from "@/server/auth/admin-actions";
import type { AccountState } from "@/server/auth/admin-types";
import { useRouter } from "next/navigation";

export function ChangePasswordForm() {
  const [state, action] = useActionState<AccountState, FormData>(changePassword, {});
  return (
    <form action={action} className="max-w-md space-y-4">
      <FormField label="Contraseña actual" htmlFor="current">
        <TextInput id="current" name="current" type="password" autoComplete="current-password" required />
      </FormField>
      <FormField label="Nueva contraseña" htmlFor="password" hint="Mínimo 10 caracteres, con mayúsculas, minúsculas, números y símbolos.">
        <TextInput id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </FormField>
      <FormField label="Repite la nueva contraseña" htmlFor="confirm">
        <TextInput id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </FormField>
      <div className="flex items-center gap-4">
        <SubmitButton pendingLabel="Actualizando…">Cambiar contraseña</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function TotpPanel({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, action] = useActionState<AccountState, FormData>(async (prev, fd) => {
    const res = await confirmTotpSetup(prev, fd);
    if (res.ok) {
      toast.success(res.message);
      setSetup(null);
      start(() => router.refresh());
    }
    return res;
  }, {});

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        {enabled ? <ShieldCheck className="size-5 text-(--adm-ok)" strokeWidth={1.3} /> : <ShieldOff className="size-5 text-taupe" strokeWidth={1.3} />}
        <p className="text-[0.875rem] text-ink">Verificación en dos pasos (app autenticadora)</p>
        <Badge tone={enabled ? "ok" : "neutral"}>{enabled ? "Activada" : "Desactivada"}</Badge>
      </div>
      <p className="text-[0.8125rem] text-taupe">
        Con TOTP, además de la contraseña pides un código de 6 dígitos de Google Authenticator, 1Password, Authy u otra app compatible.
      </p>

      {!enabled && !setup && (
        <Button
          size="sm"
          variant="gold"
          disabled={starting}
          onClick={async () => {
            setStarting(true);
            setError(null);
            const res = await startTotpSetup();
            setStarting(false);
            if (res.totp) setSetup(res.totp);
            else setError(res.error ?? "No pudimos iniciar la configuración.");
          }}
        >
          {starting ? "Preparando…" : "Activar verificación"}
        </Button>
      )}
      {error && <p role="alert" className="text-[0.8125rem] text-(--adm-bad)">{error}</p>}

      {setup && (
        <form action={action} className="space-y-4 rounded-[3px] border border-line bg-cream/60 p-5">
          <ol className="list-decimal space-y-2 pl-5 text-[0.8125rem] text-ink">
            <li>
              En tu app autenticadora agrega una cuenta con esta clave (o abre el enlace desde el celular):
              <p className="mt-2 rounded-[2px] border border-line bg-ivory px-3 py-2.5 font-mono text-[0.875rem] tracking-[0.12em] break-all select-all" data-testid="totp-secret">
                {setup.secret}
              </p>
              <a href={setup.uri} className="mt-1.5 inline-block text-[0.75rem] text-bronze underline-offset-4 hover:underline">Abrir en la app autenticadora</a>
            </li>
            <li>Ingresa el código de 6 dígitos que muestra la app:</li>
          </ol>
          <FormField label="Código" htmlFor="totp-code" className="max-w-48">
            <TextInput id="totp-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="text-center tracking-[0.4em]" />
          </FormField>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pendingLabel="Verificando…">Confirmar y activar</SubmitButton>
            <Button variant="ghost" size="sm" onClick={() => setSetup(null)}>Cancelar</Button>
            <FormMessage state={state} />
          </div>
        </form>
      )}

      {enabled && (
        <ConfirmDialog
          trigger={<Button variant="outline" size="sm">Desactivar</Button>}
          title="Desactivar la verificación en dos pasos"
          description="Volverás a ingresar solo con tu contraseña. Puedes activarla de nuevo cuando quieras."
          confirmLabel="Desactivar"
          destructive
          onConfirm={async () => {
            const res = await disableTotp();
            if (res.ok) {
              toast.success(res.message);
              start(() => router.refresh());
            } else toast.error(res.error ?? "No pudimos desactivarla.");
            return res.ok;
          }}
        />
      )}
    </div>
  );
}
