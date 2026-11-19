"use client";

import { Mail, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { CodeEntry, type CodeResendResult, type CodeVerifyResult } from "@/components/vendedoras/code-entry";
import { BigField, BigInput, BigSelect } from "@/components/vendedoras/fields";
import { BigButton, Notice, Spinner } from "@/components/vendedoras/ui";
import { formatMobile, formatRut, regions } from "@/lib/chile";
import { whatsappLink } from "@/lib/site";
import { completeSellerSignup, registerSellerAction, requestSellerOtpAction, verifySellerOtpAction } from "@/server/auth/seller-actions";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Mode = { kind: "login" } | { kind: "signup"; token: string };

type Form = { name: string; email: string; phone: string; city: string; region: string; rut: string; terms: boolean };
const empty: Form = { name: "", email: "", phone: "", city: "", region: "", rut: "", terms: false };

/**
 * Ingreso y registro de vendedoras. Registro: formulario corto -> código de 4 números -> panel.
 * Ingreso: correo -> código de 4 números -> panel.
 */
export function SellerAuthFlow({ mode }: { mode: Mode }) {
  const uid = useId();
  const router = useRouter();
  const signup = mode.kind === "signup";
  const [step, setStep] = useState<"form" | "code">("form");
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [devCode, setDevCode] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };

  const focusFirst = (names: string[]) => {
    const name = names[0];
    if (name) window.setTimeout(() => document.getElementById(`${uid}-${name}`)?.focus(), 0);
  };

  const localErrors = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (signup) {
      if (form.name.trim().length < 3) e.name = "Escribe tu nombre completo.";
      if (formatMobile(form.phone).replace(/\D/g, "").length !== 8) e.phone = "Escribe los 8 números de tu celular, después del 9.";
      if (form.city.trim().length < 2) e.city = "Escribe tu ciudad o comuna.";
      if (!form.region) e.region = "Elige tu región.";
    }
    if (!emailPattern.test(form.email.trim())) e.email = "Revisa tu correo, parece que le falta algo.";
    if (signup && !form.terms) e.terms = "Para continuar, marca que aceptas las reglas del programa.";
    return e;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const found = localErrors();
    setFormError(null);
    if (Object.keys(found).length) {
      setErrors(found);
      focusFirst(Object.keys(found));
      return;
    }
    setErrors({});
    startTransition(async () => {
      if (mode.kind === "signup") {
        const result = await registerSellerAction({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone,
          city: form.city.trim(),
          region: form.region,
          rut: form.rut.trim() || undefined,
          inviteToken: mode.token,
        });
        if (!result.ok) {
          setErrors(result.errors ?? {});
          setFormError(result.errors ? null : result.message);
          if (result.errors) focusFirst(Object.keys(result.errors));
          if (result.code === "exists") setFormError("Ya tienes una cuenta con este correo. Entra con tu correo y te enviamos un código.");
          return;
        }
        setCooldown(result.data.resendIn);
        setDevCode(result.data.devCode);
        setStep("code");
      } else {
        const result = await requestSellerOtpAction({ email: form.email.trim() });
        if (!result.ok) {
          if (result.code === "invalid_email") {
            setErrors({ email: result.message });
            focusFirst(["email"]);
          } else setFormError(result.message);
          return;
        }
        setCooldown(result.resendIn);
        setDevCode(result.devCode);
        setStep("code");
      }
    });
  };

  const verify = async (code: string): Promise<CodeVerifyResult> => {
    const result = signup ? await completeSellerSignup(form.email.trim(), code) : await verifySellerOtpAction({ email: form.email.trim(), code });
    if (!result.ok) return { ok: false, message: result.message };
    const welcome = signup || ("activated" in result && result.activated);
    router.replace(welcome ? "/vendedoras/panel?bienvenida=1" : "/vendedoras/panel");
    router.refresh();
    return { ok: true };
  };

  const resend = async (): Promise<CodeResendResult> => {
    const result = await requestSellerOtpAction({ email: form.email.trim() });
    if (!result.ok) return { ok: false, message: result.message };
    setDevCode(result.devCode);
    return { ok: true, resendIn: result.resendIn };
  };

  if (step === "code") {
    return (
      <CodeEntry
        email={form.email.trim()}
        initialCooldown={cooldown}
        devCode={devCode}
        onVerify={verify}
        onResend={resend}
        onBack={() => {
          setStep("form");
          setDevCode(undefined);
        }}
      />
    );
  }

  const field = (name: keyof Form) => ({
    id: `${uid}-${name}`,
    "aria-invalid": errors[name] ? (true as const) : undefined,
    "aria-describedby": errors[name] ? `${uid}-${name}-error` : undefined,
  });

  return (
    <form onSubmit={submit} noValidate className="w-full space-y-5" aria-label={signup ? "Registro de vendedora" : "Ingresar"}>
      {formError && <Notice tone="error">{formError}</Notice>}

      {signup && (
        <BigField label="Tu nombre completo" htmlFor={`${uid}-name`} error={errors.name}>
          <BigInput {...field("name")} name="name" autoComplete="name" autoCapitalize="words" placeholder="Ej: María González" value={form.name} onChange={(e) => set("name", e.target.value)} />
        </BigField>
      )}

      <BigField label="Tu correo" htmlFor={`${uid}-email`} error={errors.email} hint={signup ? "Ahí te llegará tu código para entrar." : "Te enviaremos un código de 4 números."}>
        <BigInput {...field("email")} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="tucorreo@gmail.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
      </BigField>

      {signup && (
        <>
          <BigField label="Tu celular" htmlFor={`${uid}-phone`} error={errors.phone}>
            <div className="flex">
              <span className="inline-flex h-14 shrink-0 items-center whitespace-nowrap rounded-l-[3px] border-[1.5px] border-r-0 border-beige bg-sand px-4 text-[1.0625rem] font-medium text-ink">+56 9</span>
              <BigInput {...field("phone")} name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="1234 5678" className="rounded-l-none" value={formatMobile(form.phone)} onChange={(e) => set("phone", e.target.value)} />
            </div>
          </BigField>

          <BigField label="Tu ciudad o comuna" htmlFor={`${uid}-city`} error={errors.city}>
            <BigInput {...field("city")} name="city" autoComplete="address-level2" placeholder="Ej: Rancagua" value={form.city} onChange={(e) => set("city", e.target.value)} />
          </BigField>

          <BigField label="Tu región" htmlFor={`${uid}-region`} error={errors.region}>
            <BigSelect {...field("region")} name="region" autoComplete="address-level1" value={form.region} onChange={(e) => set("region", e.target.value)}>
              <option value="">Elige tu región</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </BigSelect>
          </BigField>

          <BigField label="Tu RUT" htmlFor={`${uid}-rut`} optional error={errors.rut} hint="Lo usaremos solo para depositarte tu dinero.">
            <BigInput {...field("rut")} name="rut" inputMode="text" autoComplete="off" placeholder="12.345.678-9" value={form.rut} onChange={(e) => set("rut", e.target.value.length > 3 ? formatRut(e.target.value) : e.target.value)} />
          </BigField>

          <div>
            <label className="flex cursor-pointer items-start gap-4 rounded-[3px] border-[1.5px] border-beige bg-ivory p-4">
              <input
                type="checkbox"
                id={`${uid}-terms`}
                checked={form.terms}
                onChange={(e) => set("terms", e.target.checked)}
                aria-invalid={errors.terms ? true : undefined}
                aria-describedby={errors.terms ? `${uid}-terms-error` : undefined}
                className="mt-0.5 size-7 shrink-0 accent-[#87674a]"
              />
              <span className="text-[1.0625rem] leading-snug text-ink">
                Acepto las{" "}
                <Link href="/vendedoras#reglas" target="_blank" className="font-medium text-bronze underline decoration-gold underline-offset-4">
                  reglas del programa
                </Link>{" "}
                de vendedoras Caro Sáez.
              </span>
            </label>
            {errors.terms && (
              <p id={`${uid}-terms-error`} role="alert" className="mt-2 text-[1rem] leading-snug font-medium text-[#a2533f]">
                {errors.terms}
              </p>
            )}
          </div>
        </>
      )}

      <BigButton type="submit" huge disabled={pending} className="mt-2" aria-busy={pending}>
        {pending ? <Spinner /> : signup ? <UserRound aria-hidden strokeWidth={1.4} /> : <Mail aria-hidden strokeWidth={1.4} />}
        {pending ? "Un momento…" : signup ? "Crear mi cuenta" : "Enviarme el código"}
      </BigButton>

      {!signup && (
        <p className="text-center text-[1.0625rem] leading-relaxed text-ink/80">
          ¿No tienes cuenta? Para registrarte necesitas el enlace privado que te mandamos.{" "}
          <a href={whatsappLink("Hola Caro, quiero ser vendedora Caro Sáez. ¿Me envías el enlace para registrarme?")} target="_blank" rel="noreferrer" className="font-medium text-bronze underline decoration-gold underline-offset-4">
            Pídelo por WhatsApp
          </a>
          .
        </p>
      )}
    </form>
  );
}
