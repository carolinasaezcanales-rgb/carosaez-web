"use client";

import { ArrowLeft, CheckCircle2, Landmark, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useId, useState, useTransition } from "react";
import { BigField, BigInput } from "@/components/vendedoras/fields";
import { BigButton, Notice, Spinner } from "@/components/vendedoras/ui";
import { accountTypeLabels } from "@/lib/banks-cl";
import { money } from "@/lib/sellers-copy";
import { requestWithdrawalAction } from "@/server/sellers/portal-actions";
import { cn } from "@/lib/utils";

export type WithdrawAccount = { id: string; bank: string; accountType: keyof typeof accountTypeLabels; accountNumberMasked: string; holderName: string; isDefault: boolean };

type Props = {
  available: number;
  min: number;
  accounts: WithdrawAccount[];
  /** Si viene, el botón queda deshabilitado y se explica el motivo. */
  block: { reason: string; action?: { href: string; label: string } } | null;
};

/** "Retirar mi dinero" en 3 pasos: cuenta, monto, confirmar. Nada se envía hasta que ella confirma. */
export function WithdrawFlow({ available, min, accounts, block }: Props) {
  const uid = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [accountId, setAccountId] = useState(() => (accounts.find((a) => a.isDefault) ?? accounts[0])?.id ?? "");
  const [amountText, setAmountText] = useState(String(available));
  const [amountError, setAmountError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; amount: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const amount = Number(amountText.replace(/\D/g, "")) || 0;
  const account = accounts.find((a) => a.id === accountId);

  const reset = () => {
    setStep(1);
    setAmountText(String(available));
    setAmountError(null);
    setSubmitError(null);
    setDone(null);
    setAccountId((accounts.find((a) => a.isDefault) ?? accounts[0])?.id ?? "");
  };

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) {
      if (done) router.refresh();
      window.setTimeout(reset, 250);
    }
  };

  const checkAmount = () => {
    if (!amount) return "Escribe cuánto quieres retirar, solo con números.";
    if (amount < min) return `El monto mínimo para retirar es ${money(min)}.`;
    if (amount > available) return `Tu saldo disponible es ${money(available)}. Elige un monto igual o menor.`;
    return null;
  };

  const goAmount = () => {
    if (!account) return;
    setStep(2);
  };

  const goConfirm = () => {
    const problem = checkAmount();
    setAmountError(problem);
    if (!problem) setStep(3);
  };

  const confirm = () => {
    setSubmitError(null);
    startTransition(async () => {
      const result = await requestWithdrawalAction({ amount, accountId });
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }
      setDone(result.data);
      setStep(4);
    });
  };

  const disabled = Boolean(block) || available <= 0;

  return (
    <div>
      <BigButton huge disabled={disabled} aria-describedby={block ? `${uid}-block` : undefined} onClick={() => setOpen(true)}>
        <Landmark aria-hidden strokeWidth={1.4} /> Retirar mi dinero
      </BigButton>
      {block && (
        <div id={`${uid}-block`} className="mt-3">
          <Notice tone="info">
            <p>{block.reason}</p>
            {block.action && (
              <Link href={block.action.href} className="mt-2 inline-flex min-h-11 items-center font-semibold text-bronze underline decoration-gold underline-offset-4 hover:text-ink">
                {block.action.label}
              </Link>
            )}
          </Notice>
        </div>
      )}

      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px]" />
          <Dialog.Content
            data-lenis-prevent
            className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[6px] bg-cream px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-20px_60px_-25px_rgba(59,50,42,0.5)] focus:outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[32rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[3px] sm:px-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                {step < 4 && <p className="eyebrow text-[0.8125rem] text-bronze">Paso {step} de 3</p>}
                <Dialog.Title className="mt-2 font-serif text-[1.75rem] leading-tight text-ink">
                  {step === 1 && (
                    <>
                      ¿A qué <em className="text-bronze">cuenta</em>?
                    </>
                  )}
                  {step === 2 && (
                    <>
                      ¿Cuánto quieres <em className="text-bronze">retirar</em>?
                    </>
                  )}
                  {step === 3 && (
                    <>
                      Revisa y <em className="text-bronze">confirma</em>
                    </>
                  )}
                  {step === 4 && (
                    <>
                      ¡Solicitud <em className="text-bronze">enviada</em>!
                    </>
                  )}
                </Dialog.Title>
              </div>
              <Dialog.Close asChild>
                <button type="button" aria-label="Cerrar" className="-mt-2 -mr-3 flex size-12 shrink-0 items-center justify-center text-ink/70 hover:text-ink">
                  <X className="size-6" strokeWidth={1.4} aria-hidden />
                </button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">Solicitud de retiro de tu dinero disponible.</Dialog.Description>

            {step === 1 && (
              <div className="mt-5">
                <fieldset>
                  <legend className="sr-only">Cuenta donde te depositamos</legend>
                  <div className="space-y-3">
                    {accounts.map((a) => (
                      <label key={a.id} className={cn("flex cursor-pointer items-start gap-4 rounded-[3px] border-[1.5px] bg-ivory p-4", accountId === a.id ? "border-gold-deep shadow-[0_0_0_3px_rgba(201,169,100,0.25)]" : "border-beige")}>
                        <input type="radio" name={`${uid}-account`} value={a.id} checked={accountId === a.id} onChange={() => setAccountId(a.id)} className="mt-1 size-6 shrink-0 accent-[#87674a]" />
                        <span className="min-w-0 text-[1.0625rem] leading-snug text-ink">
                          <span className="block font-semibold">{a.bank}</span>
                          <span className="block text-ink/80">
                            {accountTypeLabels[a.accountType]} {a.accountNumberMasked}
                          </span>
                          <span className="block text-ink/80">{a.holderName}</span>
                          {a.isDefault && <span className="mt-1 block text-[0.9375rem] font-medium text-bronze">Cuenta principal</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <BigButton huge className="mt-6" onClick={goAmount} disabled={!account}>
                  Continuar
                </BigButton>
              </div>
            )}

            {step === 2 && (
              <div className="mt-5">
                <BigField label="Monto a retirar" htmlFor={`${uid}-amount`} error={amountError ?? undefined} hint={`Tienes ${money(available)} disponibles. El mínimo es ${money(min)}.`}>
                  <div className="relative">
                    <span aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[1.25rem] font-semibold text-ink">
                      $
                    </span>
                    <BigInput
                      id={`${uid}-amount`}
                      inputMode="numeric"
                      autoComplete="off"
                      className="pl-9 text-[1.375rem] font-semibold tabular-nums lining-nums"
                      value={amount ? amount.toLocaleString("es-CL") : ""}
                      aria-invalid={amountError ? true : undefined}
                      aria-describedby={amountError ? `${uid}-amount-error` : `${uid}-amount-hint`}
                      onChange={(e) => {
                        setAmountText(e.target.value);
                        setAmountError(null);
                      }}
                    />
                  </div>
                </BigField>
                {amount !== available && (
                  <button type="button" onClick={() => { setAmountText(String(available)); setAmountError(null); }} className="mt-3 inline-flex min-h-12 items-center text-[1.0625rem] font-medium text-bronze underline decoration-gold underline-offset-4 hover:text-ink">
                    Retirar todo lo disponible ({money(available)})
                  </button>
                )}
                <div className="mt-5 grid gap-3">
                  <BigButton huge onClick={goConfirm}>
                    Continuar
                  </BigButton>
                  <BigButton variant="ghost" onClick={() => setStep(1)}>
                    <ArrowLeft aria-hidden strokeWidth={1.4} /> Volver
                  </BigButton>
                </div>
              </div>
            )}

            {step === 3 && account && (
              <div className="mt-5">
                <dl className="divide-y divide-line rounded-[3px] border border-line bg-ivory">
                  <div className="p-4">
                    <dt className="text-[1rem] text-ink/75">Vas a retirar</dt>
                    <dd className="mt-1 font-serif text-[2.25rem] leading-none text-ink tabular-nums lining-nums">{money(amount)}</dd>
                  </div>
                  <div className="p-4">
                    <dt className="text-[1rem] text-ink/75">Te lo depositamos en</dt>
                    <dd className="mt-1 text-[1.0625rem] leading-snug font-medium text-ink">
                      {account.bank}
                      <span className="block font-normal text-ink/80">
                        {accountTypeLabels[account.accountType]} {account.accountNumberMasked}
                      </span>
                      <span className="block font-normal text-ink/80">{account.holderName}</span>
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 text-[1.0625rem] leading-relaxed text-ink/85">Revisamos tu solicitud y te avisamos por correo cuando el dinero esté depositado.</p>
                {submitError && <Notice tone="error" className="mt-4">{submitError}</Notice>}
                <div className="mt-5 grid gap-3">
                  <BigButton huge onClick={confirm} disabled={pending} aria-busy={pending}>
                    {pending ? <Spinner /> : null}
                    {pending ? "Enviando…" : "Sí, retirar mi dinero"}
                  </BigButton>
                  <BigButton variant="ghost" onClick={() => setStep(2)} disabled={pending}>
                    <ArrowLeft aria-hidden strokeWidth={1.4} /> Cambiar el monto
                  </BigButton>
                </div>
              </div>
            )}

            {step === 4 && done && (
              <div className="mt-5 text-center">
                <CheckCircle2 className="mx-auto size-16 text-[#1b7a48]" strokeWidth={1.2} aria-hidden />
                <p className="mt-4 text-[1.1875rem] leading-relaxed text-ink">
                  Pediste retirar <strong>{money(done.amount)}</strong>. Te avisamos por correo apenas lo depositemos.
                </p>
                <p className="mt-2 text-[1rem] text-ink/70">Número de solicitud: {done.id}</p>
                <BigButton huge className="mt-6" onClick={() => onOpenChange(false)}>
                  Listo
                </BigButton>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
