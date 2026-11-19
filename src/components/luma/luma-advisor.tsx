"use client";

import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { ChoiceGroup } from "./choice-group";
import { LumaResults, type LumaResult } from "./luma-results";
import {
  budgetOptions,
  loadingMessages,
  occasionSuggestions,
  recipientOptions,
  SEEK_MAX,
  SEEK_MIN,
  styleOptions,
} from "./options";
import { PhotoStep, type LumaPhoto } from "./photo-step";

const ease = [0.22, 1, 0.36, 1] as const;
const steps = ["Tu foto", "Para quién", "Qué buscas"] as const;

type Recipient = (typeof recipientOptions)[number]["value"];
type Budget = (typeof budgetOptions)[number]["value"];
type Style = (typeof styleOptions)[number]["value"];
type Errors = Partial<Record<"destinatario" | "presupuesto" | "estilo" | "busca" | "consentimiento", string>>;

export function LumaAdvisor() {
  const id = useId();
  const [step, setStep] = useState(0);
  const [photo, setPhoto] = useState<LumaPhoto | null>(null);
  const [destinatario, setDestinatario] = useState<Recipient | "">("");
  const [ocasion, setOcasion] = useState("");
  const [presupuesto, setPresupuesto] = useState<Budget | "">("");
  const [estilo, setEstilo] = useState<Style | "">("");
  const [busca, setBusca] = useState("");
  const [yaUsa, setYaUsa] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [messageIndex, setMessageIndex] = useState(0);
  const [serverError, setServerError] = useState<string>();
  const [result, setResult] = useState<LumaResult | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!loading) return;
    const timer = window.setInterval(() => setMessageIndex((i) => Math.min(i + 1, loadingMessages.length - 1)), 4500);
    return () => window.clearInterval(timer);
  }, [loading]);
  useEffect(() => () => abortRef.current?.abort(), []);

  // La vista solo se mueve si el comienzo del asesor quedó fuera de pantalla (nunca zoom ni saltos mientras escribes).
  const keepInView = () => {
    const top = topRef.current?.getBoundingClientRect().top;
    if (top !== undefined && top < 0) topRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
  };

  const goTo = (next: number) => {
    setStep(next);
    keepInView();
  };

  const next = () => {
    if (step === 1) {
      const e: Errors = {};
      if (!destinatario) e.destinatario = "Elige para quién es la joya.";
      if (!presupuesto) e.presupuesto = "Elige un presupuesto.";
      if (!estilo) e.estilo = "Elige un estilo, o «No sé».";
      setErrors(e);
      if (Object.keys(e).length) return;
    }
    setErrors({});
    goTo(step + 1);
  };

  const submit = async () => {
    const e: Errors = {};
    const text = busca.trim();
    if (text.length < SEEK_MIN) e.busca = `Cuéntame un poco más (al menos ${SEEK_MIN} caracteres).`;
    if (!consent) e.consentimiento = "Necesito tu autorización para continuar.";
    setErrors(e);
    if (Object.keys(e).length) return;

    const form = new FormData();
    form.set("destinatario", destinatario);
    form.set("ocasion", ocasion.trim());
    form.set("presupuesto", presupuesto);
    form.set("estilo", estilo);
    form.set("busca", text);
    form.set("yaUsa", yaUsa.trim());
    form.set("consentimiento", "true");
    if (photo) form.set("foto", photo.blob, "foto.jpg");

    setServerError(undefined);
    setMessageIndex(0);
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 70_000);
    try {
      const res = await fetch("/api/luma", { method: "POST", body: form, signal: controller.signal });
      const data = (await res.json().catch(() => null)) as (LumaResult & { ok?: boolean; error?: string }) | null;
      if (!res.ok || !data?.ok) {
        setServerError(data?.error ?? "Luma no pudo responder esta vez. Inténtalo de nuevo en un momento.");
        return;
      }
      setResult({ perfil: data.perfil, recomendaciones: data.recomendaciones, consejo: data.consejo });
    } catch {
      setServerError("No pudimos conectar con Luma. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  };

  const reset = () => {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null);
    setDestinatario("");
    setOcasion("");
    setPresupuesto("");
    setEstilo("");
    setBusca("");
    setYaUsa("");
    setConsent(false);
    setErrors({});
    setServerError(undefined);
    setResult(null);
    setStep(0);
    keepInView();
  };

  if (result) {
    return (
      <div ref={topRef} className="scroll-mt-24">
        <LumaResults result={result} onReset={reset} />
      </div>
    );
  }

  const length = busca.trim().length;

  return (
    <div ref={topRef} className="mx-auto max-w-2xl scroll-mt-24">
      <ol aria-label="Pasos" className="mb-10 grid grid-cols-3 gap-2">
        {steps.map((label, index) => (
          <li key={label} aria-current={index === step ? "step" : undefined} className="min-w-0">
            <div className={cn("h-px transition-colors duration-500", index <= step ? "bg-gold-deep" : "bg-line")} />
            <p className={cn("eyebrow mt-3 truncate text-[0.5625rem]", index === step ? "text-ink" : "text-taupe/70")}>
              <span className="tabular-nums">{index + 1}</span> · {label}
            </p>
          </li>
        ))}
      </ol>

      <div className="relative min-h-[22rem]">
        <fieldset disabled={loading} className="min-w-0 border-0 p-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.45, ease }}
            >
              {step === 0 && (
                <section aria-labelledby={`${id}-s1`}>
                  <h2 id={`${id}-s1`} className="font-serif text-display-sm text-ink">
                    Muéstrale tu estilo a <em className="text-bronze">Luma</em>
                  </h2>
                  <p className="mt-3 mb-7 text-[0.9375rem] leading-relaxed text-taupe">
                    Opcional. Si prefieres, sáltate este paso y cuéntame con palabras.
                  </p>
                  <PhotoStep photo={photo} onChange={setPhoto} />
                </section>
              )}

              {step === 1 && (
                <section aria-labelledby={`${id}-s2`} className="space-y-8">
                  <h2 id={`${id}-s2`} className="font-serif text-display-sm text-ink">
                    ¿Para quién es la <em className="text-bronze">joya?</em>
                  </h2>
                  <ChoiceGroup legend="Para quién" options={recipientOptions} value={destinatario} onChange={(v) => { setDestinatario(v); setErrors((e) => ({ ...e, destinatario: undefined })); }} error={errors.destinatario} />
                  <Field label="Ocasión (opcional)" htmlFor={`${id}-ocasion`}>
                    <Input
                      id={`${id}-ocasion`}
                      list={`${id}-ocasiones`}
                      value={ocasion}
                      maxLength={80}
                      onChange={(event) => setOcasion(event.target.value)}
                      placeholder="Cumpleaños, aniversario, un gusto…"
                      autoComplete="off"
                    />
                    <datalist id={`${id}-ocasiones`}>
                      {occasionSuggestions.map((o) => (
                        <option key={o} value={o} />
                      ))}
                    </datalist>
                  </Field>
                  <ChoiceGroup legend="Presupuesto" options={budgetOptions} value={presupuesto} onChange={(v) => { setPresupuesto(v); setErrors((e) => ({ ...e, presupuesto: undefined })); }} error={errors.presupuesto} columns="grid-cols-2" />
                  <ChoiceGroup legend="Estilo" options={styleOptions} value={estilo} onChange={(v) => { setEstilo(v); setErrors((e) => ({ ...e, estilo: undefined })); }} error={errors.estilo} columns="grid-cols-2 sm:grid-cols-4" />
                </section>
              )}

              {step === 2 && (
                <section aria-labelledby={`${id}-s3`} className="space-y-7">
                  <h2 id={`${id}-s3`} className="font-serif text-display-sm text-ink">
                    Cuéntame qué <em className="text-bronze">buscas</em>
                  </h2>
                  <Field label="Cuéntame qué buscas" htmlFor={`${id}-busca`} error={errors.busca}>
                    <Textarea
                      id={`${id}-busca`}
                      value={busca}
                      maxLength={SEEK_MAX}
                      rows={5}
                      onChange={(event) => { setBusca(event.target.value); if (event.target.value.trim().length >= SEEK_MIN) setErrors((e) => ({ ...e, busca: undefined })); }}
                      aria-invalid={errors.busca ? true : undefined}
                      aria-describedby={errors.busca ? `${id}-busca-error` : `${id}-busca-count`}
                      placeholder="Por ejemplo: unos aros sencillos para el día a día, que no pesen y combinen con dorado."
                    />
                    <p id={`${id}-busca-count`} className={cn("mt-2 text-right text-[0.75rem] tabular-nums", length >= SEEK_MIN ? "text-taupe" : "text-taupe/70")}>
                      {length}/{SEEK_MAX}
                      {length < SEEK_MIN && ` · mínimo ${SEEK_MIN}`}
                    </p>
                  </Field>
                  <Field label="Joyas que ya usa (opcional)" htmlFor={`${id}-yausa`} hint="Así Luma complementa lo que ya tiene.">
                    <Input
                      id={`${id}-yausa`}
                      value={yaUsa}
                      maxLength={300}
                      onChange={(event) => setYaUsa(event.target.value)}
                      placeholder="Una cadena fina, argollas doradas…"
                    />
                  </Field>

                  <div>
                    <label className="flex cursor-pointer items-start gap-3.5 text-[0.875rem] leading-relaxed text-ink">
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={(event) => { setConsent(event.target.checked); if (event.target.checked) setErrors((e) => ({ ...e, consentimiento: undefined })); }}
                        aria-describedby={errors.consentimiento ? `${id}-consent-error` : undefined}
                        aria-invalid={errors.consentimiento ? true : undefined}
                        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--color-gold-deep)]"
                      />
                      <span>
                        {photo
                          ? "Acepto que Luma analice mi foto para recomendarme joyas; no se guarda."
                          : "Acepto que Luma analice lo que escribo para recomendarme joyas; no se guarda nada."}{" "}
                        <Link href="/privacidad" className="link-underline text-bronze" target="_blank">
                          Política de privacidad
                        </Link>
                      </span>
                    </label>
                    {errors.consentimiento && (
                      <p id={`${id}-consent-error`} role="alert" className="mt-2 text-[0.75rem] text-[#a2533f]">
                        {errors.consentimiento}
                      </p>
                    )}
                  </div>
                </section>
              )}
            </motion.div>
          </AnimatePresence>
        </fieldset>

        <div aria-live="polite" className="mt-6">
          {serverError && (
            <p role="alert" className="rounded-[2px] border border-[#b5654f]/40 bg-blush/40 px-4 py-3 text-[0.875rem] leading-relaxed text-[#8a4331]">
              {serverError}
            </p>
          )}
        </div>
      </div>

      <div className="mt-8 flex items-center justify-between gap-4 border-t border-line pt-6">
        {step > 0 ? (
          <Button variant="ghost" onClick={() => goTo(step - 1)} disabled={loading}>
            <ArrowLeft strokeWidth={1.3} />
            Atrás
          </Button>
        ) : (
          <span />
        )}
        {step < 2 ? (
          <Button size="lg" onClick={next}>
            {step === 0 && !photo ? "Seguir sin foto" : "Continuar"}
            <ArrowRight strokeWidth={1.3} />
          </Button>
        ) : (
          <Button size="lg" variant="gold" onClick={submit} disabled={loading}>
            {loading ? <LoaderCircle className="animate-spin" strokeWidth={1.3} /> : <Sparkle className="size-3" />}
            Pedir mi selección
          </Button>
        )}
      </div>

      <AnimatePresence>
        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[80] grid place-items-center bg-cream/92 px-6 backdrop-blur-sm"
          >
            <div className="text-center">
              <Sparkle className="mx-auto size-8 animate-twinkle text-gold" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={messageIndex}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.4, ease }}
                  className="mt-6 font-serif text-display-sm text-ink"
                >
                  {loadingMessages[messageIndex]}
                </motion.p>
              </AnimatePresence>
              <p className="mt-3 text-[0.8125rem] text-taupe">Puede tardar unos segundos.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
