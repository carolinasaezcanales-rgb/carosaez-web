"use client";

import { ArrowLeft, LoaderCircle, Mail } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input } from "@/components/ui/field";
import { requestOtpAction, verifyOtpAction } from "@/server/auth/customer-actions";
import type { CustomerProfile } from "@/server/auth/customer-types";
import { useCustomer } from "@/stores/customer";
import { cn } from "@/lib/utils";

const CODE_LENGTH = 6;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type LoginSuccess = { email: string; isNew: boolean; profile?: CustomerProfile };

type Props = {
  /** Correo precargado (checkout). Si viene, `lockEmail` evita editarlo. */
  initialEmail?: string;
  /** Texto del botón de la primera etapa. */
  sendLabel?: string;
  /** Se ejecuta cuando el código fue verificado y la sesión ya quedó abierta. */
  onSuccess: (result: LoginSuccess) => void;
  /** Enfoca el campo al montar (páginas y diálogos). */
  autoFocus?: boolean;
  /** Si hay correo precargado, empieza directamente pidiendo el código. */
  startWithCode?: boolean;
  className?: string;
};

const formatCountdown = (seconds: number) => `0:${String(seconds).padStart(2, "0")}`;

/** Ingreso sin contraseña: correo -> código de 6 dígitos. Accesible, con autoavance, pegado y reenvío con cuenta atrás. */
export function OtpLogin({ initialEmail = "", sendLabel = "Enviarme un código", onSuccess, autoFocus = true, startWithCode = false, className }: Props) {
  const uid = useId();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const submitting = useRef(false);
  const started = useRef(false);

  // Cuenta atrás del reenvío.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  // Foco al cambiar de etapa.
  useEffect(() => {
    if (step === "code") boxes.current[0]?.focus();
    else if (autoFocus) emailRef.current?.focus();
  }, [step, autoFocus]);

  const send = useCallback(
    async (address: string, resend = false) => {
      if (!emailPattern.test(address.trim())) {
        setError("Revisa tu correo, parece incompleto.");
        emailRef.current?.focus();
        return false;
      }
      setPending("send");
      setError(null);
      setNotice(null);
      const result = await requestOtpAction({ email: address.trim() });
      setPending(null);
      if (!result.ok) {
        setError(result.message);
        if (result.code === "invalid_email") emailRef.current?.focus();
        return false;
      }
      setCooldown(result.resendIn);
      setDigits(Array(CODE_LENGTH).fill(""));
      setNotice(resend ? "Te enviamos un código nuevo." : null);
      setStep("code");
      return true;
    },
    [],
  );

  // Checkout: el correo ya está escrito; pide el código al montar.
  useEffect(() => {
    if (startWithCode && initialEmail && !started.current) {
      started.current = true;
      void send(initialEmail);
    }
  }, [startWithCode, initialEmail, send]);

  const verify = useCallback(
    async (code: string) => {
      if (submitting.current) return;
      submitting.current = true;
      setPending("verify");
      setError(null);
      const result = await verifyOtpAction({ email: email.trim(), code });
      setPending(null);
      submitting.current = false;
      if (result.ok) {
        useCustomer.getState().setAuthed(result.email, result.profile?.firstName || null);
        onSuccess({ email: result.email, isNew: result.isNew, profile: result.profile });
        return;
      }
      setError(result.message);
      setDigits(Array(CODE_LENGTH).fill(""));
      if (result.code === "invalid_code" || result.code === "invalid_format" || result.code === "unavailable") {
        window.setTimeout(() => boxes.current[0]?.focus(), 0);
      }
    },
    [email, onSuccess],
  );

  const fill = (from: number, raw: string) => {
    const incoming = raw.replace(/\D/g, "");
    if (!incoming) return;
    const next = [...digits];
    let index = incoming.length >= CODE_LENGTH ? 0 : from;
    for (const char of incoming) {
      if (index >= CODE_LENGTH) break;
      next[index++] = char;
    }
    setDigits(next);
    setError(null);
    if (next.every(Boolean)) {
      boxes.current[CODE_LENGTH - 1]?.blur();
      void verify(next.join(""));
    } else {
      boxes.current[Math.min(index, CODE_LENGTH - 1)]?.focus();
    }
  };

  const onKeyDown = (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      if (digits[index]) {
        setDigits((current) => current.map((d, i) => (i === index ? "" : d)));
      } else if (index > 0) {
        event.preventDefault();
        setDigits((current) => current.map((d, i) => (i === index - 1 ? "" : d)));
        boxes.current[index - 1]?.focus();
      }
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      boxes.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      event.preventDefault();
      boxes.current[index + 1]?.focus();
    }
  };

  const onPaste = (index: number) => (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    fill(index, event.clipboardData.getData("text"));
  };

  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    void send(email);
  };

  const changeEmail = () => {
    setStep("email");
    setError(null);
    setNotice(null);
    setDigits(Array(CODE_LENGTH).fill(""));
  };

  const busy = pending !== null;

  if (step === "email") {
    return (
      <form onSubmit={submitEmail} noValidate className={cn("w-full", className)} aria-label="Ingresar con tu correo">
        <Field label="Correo electrónico" htmlFor={`${uid}-email`} error={error ?? undefined}>
          <Input
            ref={emailRef}
            id={`${uid}-email`}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="tu@correo.cl"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-email-error` : undefined}
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        <Button type="submit" size="lg" disabled={busy} className="mt-6 w-full">
          {pending === "send" ? <LoaderCircle className="animate-spin" strokeWidth={1.4} /> : <Mail strokeWidth={1.3} />}
          {pending === "send" ? "Enviando…" : sendLabel}
        </Button>
        <p className="mt-5 text-center text-[0.75rem] leading-relaxed text-taupe">
          Sin contraseñas: te enviamos un código de 6 dígitos. Si es tu primera vez, tu cuenta se crea sola al verificarlo.
        </p>
      </form>
    );
  }

  return (
    <div className={cn("w-full", className)}>
      <div role="group" aria-labelledby={`${uid}-code-title`}>
        <p id={`${uid}-code-title`} className="text-center text-[0.875rem] leading-relaxed text-ink">
          Escribe el código que enviamos a<br />
          <strong className="font-medium break-all">{email.trim()}</strong>
        </p>
        <div className="mt-6 flex justify-center gap-2 sm:gap-3">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(node) => {
                boxes.current[index] = node;
              }}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={index === 0 ? CODE_LENGTH : 2}
              value={digit}
              disabled={busy}
              aria-label={`Dígito ${index + 1} de ${CODE_LENGTH}`}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${uid}-code-error` : undefined}
              onChange={(event) => {
                const value = event.target.value.replace(/\D/g, "");
                if (!value) {
                  setDigits((current) => current.map((d, i) => (i === index ? "" : d)));
                  return;
                }
                // Un solo dígito reemplaza; varios (autocompletado del teléfono o pegado) se reparten.
                const typed =
                  value.length === 2 && digit ? (value.startsWith(digit) ? value.slice(1) : value.slice(0, 1)) : value;
                fill(index, typed);
              }}
              onKeyDown={onKeyDown(index)}
              onPaste={onPaste(index)}
              onFocus={(event) => event.target.select()}
              className={cn(
                "h-14 w-10 rounded-[2px] border border-line bg-ivory/80 text-center font-serif text-[1.6rem] text-ink tabular-nums transition-[border-color,background-color] duration-300 hover:border-beige focus:border-gold-deep focus:bg-ivory focus:outline-none disabled:opacity-60 aria-[invalid=true]:border-[#b5654f]/70 sm:h-16 sm:w-12",
              )}
            />
          ))}
        </div>
      </div>

      <div className="mt-4 min-h-6 text-center" aria-live="polite">
        {pending === "verify" ? (
          <p className="inline-flex items-center gap-2 text-[0.75rem] text-taupe">
            <LoaderCircle className="size-3.5 animate-spin" strokeWidth={1.4} /> Verificando…
          </p>
        ) : error ? (
          <FieldError id={`${uid}-code-error`}>{error}</FieldError>
        ) : notice ? (
          <p className="text-[0.75rem] text-bronze">{notice}</p>
        ) : null}
      </div>

      <div className="mt-6 flex flex-col items-center gap-3 text-[0.75rem] text-taupe">
        {cooldown > 0 ? (
          <p>
            ¿No te llegó? Puedes pedir otro en <span className="tabular-nums">{formatCountdown(cooldown)}</span>
          </p>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void send(email, true)}
            className="eyebrow text-[0.625rem] text-bronze underline decoration-gold underline-offset-4 transition-colors hover:text-ink disabled:opacity-50"
          >
            Reenviar código
          </button>
        )}
        <button
          type="button"
          onClick={changeEmail}
          disabled={busy}
          className="inline-flex items-center gap-2 transition-colors hover:text-ink disabled:opacity-50"
        >
          <ArrowLeft className="size-3.5" strokeWidth={1.3} /> Usar otro correo
        </button>
        <p className="max-w-xs text-center text-[0.6875rem] text-taupe/80">Revisa también tu carpeta de spam. El código vence en 10 minutos.</p>
      </div>
    </div>
  );
}
