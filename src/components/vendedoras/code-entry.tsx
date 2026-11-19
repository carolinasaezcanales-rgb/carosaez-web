"use client";

import { ArrowLeft, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { BigButton } from "@/components/vendedoras/ui";
import { cn } from "@/lib/utils";

const LENGTH = 4;

export type CodeVerifyResult = { ok: true } | { ok: false; message: string; clear?: boolean };
export type CodeResendResult = { ok: true; resendIn: number } | { ok: false; message: string };

/**
 * Pantalla de "código de 4 números": cuatro casillas grandes, autoenfoque, pegado desde el SMS o el correo,
 * reenvío con cuenta regresiva y mensajes de error amables. No usa la palabra OTP.
 */
export function CodeEntry({ email, initialCooldown, onVerify, onResend, onBack, devCode }: { email: string; initialCooldown: number; onVerify: (code: string) => Promise<CodeVerifyResult>; onResend: () => Promise<CodeResendResult>; onBack: () => void; devCode?: string }) {
  const uid = useId();
  const [digits, setDigits] = useState<string[]>(() => Array(LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"verify" | "resend" | null>(null);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const submitting = useRef(false);

  useEffect(() => {
    boxes.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const verify = useCallback(
    async (code: string) => {
      if (submitting.current) return;
      submitting.current = true;
      setBusy("verify");
      setError(null);
      setNotice(null);
      try {
        const result = await onVerify(code);
        if (!result.ok) {
          setError(result.message);
          setDigits(Array(LENGTH).fill(""));
          window.setTimeout(() => boxes.current[0]?.focus(), 0);
        }
        // Si fue correcto, el padre navega: dejamos "Revisando…" visible.
        else return;
      } catch {
        setError("No pudimos revisar el código ahora. Inténtalo de nuevo.");
        setDigits(Array(LENGTH).fill(""));
      }
      setBusy(null);
      submitting.current = false;
    },
    [onVerify],
  );

  const fill = (from: number, raw: string) => {
    const incoming = raw.replace(/\D/g, "");
    if (!incoming) return;
    const next = [...digits];
    let index = incoming.length >= LENGTH ? 0 : from;
    for (const char of incoming) {
      if (index >= LENGTH) break;
      next[index++] = char;
    }
    setDigits(next);
    setError(null);
    if (next.every(Boolean)) {
      boxes.current[LENGTH - 1]?.blur();
      void verify(next.join(""));
    } else {
      boxes.current[Math.min(index, LENGTH - 1)]?.focus();
    }
  };

  const onKeyDown = (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      if (digits[index]) {
        setDigits((c) => c.map((d, i) => (i === index ? "" : d)));
      } else if (index > 0) {
        event.preventDefault();
        setDigits((c) => c.map((d, i) => (i === index - 1 ? "" : d)));
        boxes.current[index - 1]?.focus();
      }
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      boxes.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < LENGTH - 1) {
      event.preventDefault();
      boxes.current[index + 1]?.focus();
    }
  };

  const onPaste = (index: number) => (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    fill(index, event.clipboardData.getData("text"));
  };

  const resend = async () => {
    setBusy("resend");
    setError(null);
    setNotice(null);
    const result = await onResend();
    setBusy(null);
    if (result.ok) {
      setCooldown(result.resendIn);
      setDigits(Array(LENGTH).fill(""));
      setNotice("Listo, te enviamos un código nuevo.");
      window.setTimeout(() => boxes.current[0]?.focus(), 0);
    } else {
      setError(result.message);
    }
  };

  const locked = busy !== null;

  return (
    <div className="w-full text-center">
      <h2 id={`${uid}-title`} className="font-serif text-[1.75rem] leading-tight text-ink">
        Escribe tu <em className="text-bronze">código</em>
      </h2>
      <p className="mx-auto mt-3 max-w-sm text-[1.0625rem] leading-relaxed text-ink/80">
        Te enviamos un código de 4 números a<br />
        <strong className="font-semibold break-all text-ink">{email}</strong>
      </p>

      <div role="group" aria-labelledby={`${uid}-title`} className="mt-7 flex justify-center gap-3">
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
            maxLength={index === 0 ? LENGTH : 2}
            value={digit}
            disabled={locked}
            aria-label={`Número ${index + 1} de ${LENGTH}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-error` : undefined}
            onChange={(event) => {
              const value = event.target.value.replace(/\D/g, "");
              if (!value) {
                setDigits((c) => c.map((d, i) => (i === index ? "" : d)));
                return;
              }
              const typed = value.length === 2 && digit ? (value.startsWith(digit) ? value.slice(1) : value.slice(0, 1)) : value;
              fill(index, typed);
            }}
            onKeyDown={onKeyDown(index)}
            onPaste={onPaste(index)}
            onFocus={(event) => event.target.select()}
            className={cn(
              "h-[4.25rem] w-[3.75rem] rounded-[3px] border-[1.5px] border-beige bg-ivory text-center font-serif text-[2.25rem] text-ink tabular-nums lining-nums transition-[border-color,box-shadow] duration-300 focus:border-gold-deep focus:shadow-[0_0_0_3px_rgba(201,169,100,0.28)] focus:outline-none disabled:opacity-60 aria-[invalid=true]:border-[#a2533f] sm:h-[4.75rem] sm:w-[4.25rem]",
            )}
          />
        ))}
      </div>

      <div className="mt-5 min-h-14" aria-live="polite">
        {busy === "verify" ? (
          <p className="inline-flex items-center gap-2.5 text-[1.0625rem] text-ink/80">
            <LoaderCircle className="size-5 animate-spin" strokeWidth={1.5} /> Revisando tu código…
          </p>
        ) : error ? (
          <p id={`${uid}-error`} role="alert" className="mx-auto max-w-sm text-[1.0625rem] leading-snug font-medium text-[#a2533f]">
            {error}
          </p>
        ) : notice ? (
          <p className="text-[1.0625rem] font-medium text-[#1b7a48]">{notice}</p>
        ) : null}
        {devCode && <p className="mt-2 text-[0.9375rem] text-ink/70">Modo de pruebas: tu código es {devCode}</p>}
      </div>

      <div className="mt-3 flex flex-col items-center gap-3">
        {cooldown > 0 ? (
          <p className="text-[1.0625rem] text-ink/80">
            ¿No te llegó? Puedes pedir otro en <span className="font-semibold tabular-nums lining-nums">0:{String(cooldown).padStart(2, "0")}</span>
          </p>
        ) : (
          <BigButton variant="outline" disabled={locked} onClick={() => void resend()}>
            {busy === "resend" ? "Enviando…" : "Reenviar el código"}
          </BigButton>
        )}
        <p className="max-w-sm text-[1rem] leading-relaxed text-ink/70">Si no lo ves, revisa tu carpeta de spam o correo no deseado. El código dura 10 minutos.</p>
        <button type="button" onClick={onBack} disabled={locked} className="mt-1 inline-flex min-h-12 items-center gap-2 px-3 text-[1.0625rem] font-medium text-bronze underline decoration-gold underline-offset-4 hover:text-ink disabled:opacity-50">
          <ArrowLeft className="size-5" strokeWidth={1.4} aria-hidden /> Cambiar mi correo
        </button>
      </div>
    </div>
  );
}
