"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { formatMobile, formatRut, isValidMobile, isValidRut } from "@/lib/chile";
import { deleteAccountAction, setNewsletterAction, updateProfileAction } from "@/server/auth/customer-actions";
import type { CustomerProfile } from "@/server/auth/customer-types";
import { useCustomer } from "@/stores/customer";

export function ProfileForm({ profile }: { profile: CustomerProfile }) {
  const uid = useId();
  const router = useRouter();
  const [values, setValues] = useState({
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone ? formatMobile(profile.phone) : "",
    rut: profile.rut,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newsletter, setNewsletter] = useState(profile.marketingOptIn);
  const [pending, startTransition] = useTransition();
  const [newsletterPending, startNewsletter] = useTransition();
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletePending, startDelete] = useTransition();
  const id = (name: string) => `${uid}-${name}`;

  const save = (event: FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (values.phone && !isValidMobile(values.phone)) next.phone = "Ingresa los 8 dígitos de tu celular.";
    if (values.rut && !isValidRut(values.rut)) next.rut = "Este RUT no es válido. ¿Lo revisas?";
    setErrors(next);
    if (Object.keys(next).length) return;
    startTransition(async () => {
      const result = await updateProfileAction(values);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        toast(result.message);
        return;
      }
      useCustomer.getState().setName(values.firstName.trim() || null);
      toast("Tus datos quedaron guardados.");
      router.refresh();
    });
  };

  const toggleNewsletter = (checked: boolean) => {
    setNewsletter(checked);
    startNewsletter(async () => {
      const result = await setNewsletterAction({ subscribed: checked });
      if (!result.ok) {
        setNewsletter(!checked);
        toast(result.message);
        return;
      }
      toast(checked ? "Te suscribimos a las novedades." : "Te diste de baja de las novedades.");
    });
  };

  const removeAccount = () =>
    startDelete(async () => {
      const result = await deleteAccountAction({ confirm });
      if (!result.ok) {
        setDeleteError(result.errors?.confirm ?? result.message);
        return;
      }
      useCustomer.getState().clear();
      toast("Tu cuenta fue eliminada.");
      router.replace("/");
      router.refresh();
    });

  return (
    <div className="max-w-2xl space-y-14">
      <form onSubmit={save} noValidate aria-label="Mis datos">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Correo" htmlFor={id("email")} hint="Es con el que ingresas; no se puede cambiar." className="sm:col-span-2">
            <Input id={id("email")} value={profile.email} readOnly aria-readonly className="text-taupe" />
          </Field>
          <Field label="Nombre" htmlFor={id("first")} error={errors.firstName}>
            <Input id={id("first")} value={values.firstName} maxLength={60} autoComplete="given-name" onChange={(e) => setValues({ ...values, firstName: e.target.value })} />
          </Field>
          <Field label="Apellido" htmlFor={id("last")} error={errors.lastName}>
            <Input id={id("last")} value={values.lastName} maxLength={60} autoComplete="family-name" onChange={(e) => setValues({ ...values, lastName: e.target.value })} />
          </Field>
          <Field label="Celular" htmlFor={id("phone")} error={errors.phone} hint="Para coordinar la entrega.">
            <div className="relative">
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-4 flex items-center gap-3 text-[0.875rem] text-taupe">
                +56 9<span className="h-4 w-px bg-line" />
              </span>
              <Input
                id={id("phone")}
                value={values.phone}
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                placeholder="1234 5678"
                aria-label="Celular, 8 dígitos después de +56 9"
                aria-invalid={errors.phone ? true : undefined}
                onChange={(e) => setValues({ ...values, phone: formatMobile(e.target.value) })}
                className="pl-[4.6rem] tabular-nums"
              />
            </div>
          </Field>
          <Field label="RUT (opcional)" htmlFor={id("rut")} error={errors.rut} hint="Para emitir tu boleta a tu nombre.">
            <Input
              id={id("rut")}
              value={values.rut}
              maxLength={14}
              placeholder="12.345.678-5"
              autoComplete="off"
              aria-invalid={errors.rut ? true : undefined}
              onChange={(e) => setValues({ ...values, rut: e.target.value })}
              onBlur={() => values.rut.trim() && setValues((v) => ({ ...v, rut: formatRut(v.rut) }))}
              className="tabular-nums"
            />
          </Field>
        </div>
        <Button type="submit" disabled={pending} className="mt-8">
          {pending && <LoaderCircle className="animate-spin" strokeWidth={1.4} />} Guardar cambios
        </Button>
      </form>

      <section aria-labelledby={id("news")} className="border-t border-line pt-10">
        <h3 id={id("news")} className="font-serif text-[1.4rem] text-ink">
          Novedades
        </h3>
        <label className="mt-5 flex cursor-pointer items-start gap-3 text-[0.875rem] text-ink/85">
          <input
            type="checkbox"
            checked={newsletter}
            disabled={newsletterPending}
            onChange={(e) => toggleNewsletter(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 cursor-pointer accent-bronze"
          />
          <span>
            Quiero recibir lanzamientos y novedades de Caro Sáez.
            <span className="block text-[0.75rem] text-taupe">Sin spam. Puedes cambiar esto cuando quieras.</span>
          </span>
        </label>
      </section>

      <section aria-labelledby={id("del")} className="border-t border-line pt-10">
        <h3 id={id("del")} className="font-serif text-[1.4rem] text-ink">
          Eliminar mi cuenta
        </h3>
        <p className="mt-3 max-w-xl text-[0.8125rem] leading-relaxed text-taupe">
          Borramos tus datos personales, direcciones y suscripción. Conservamos el historial de tus pedidos por obligaciones tributarias. Siempre podrás volver a ingresar con un código y crear una cuenta nueva.
        </p>
        {!deleting ? (
          <Button variant="outline" onClick={() => setDeleting(true)} className="mt-6">
            Eliminar mi cuenta
          </Button>
        ) : (
          <div className="mt-6 max-w-md rounded-[3px] border border-[#b5654f]/30 bg-[#b5654f]/[0.04] p-5">
            <Field label="Escribe tu correo para confirmar" htmlFor={id("confirm")} error={deleteError ?? undefined}>
              <Input id={id("confirm")} type="email" autoComplete="off" value={confirm} placeholder={profile.email} onChange={(e) => { setConfirm(e.target.value); setDeleteError(null); }} />
            </Field>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button onClick={removeAccount} disabled={deletePending || !confirm.trim()}>
                {deletePending && <LoaderCircle className="animate-spin" strokeWidth={1.4} />} Sí, eliminar
              </Button>
              <Button variant="ghost" onClick={() => { setDeleting(false); setConfirm(""); setDeleteError(null); }} disabled={deletePending}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
