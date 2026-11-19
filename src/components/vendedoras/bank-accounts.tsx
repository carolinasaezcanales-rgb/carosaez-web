"use client";

import { Landmark, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { BigField, BigInput, BigSelect } from "@/components/vendedoras/fields";
import { BigButton, Card, Notice, Spinner, StatusPill } from "@/components/vendedoras/ui";
import { accountTypeLabels, chileanBanks } from "@/lib/banks-cl";
import { formatRut, isValidRut } from "@/lib/chile";
import { removeBankAccountAction, saveBankAccountAction, setDefaultBankAccountAction } from "@/server/sellers/portal-actions";

export type AccountView = { id: string; bank: string; accountType: keyof typeof accountTypeLabels; accountNumberMasked: string; holderName: string; holderRut: string; email: string; isDefault: boolean };

type FormState = { id?: string; bank: string; accountType: string; accountNumber: string; holderName: string; holderRut: string; email: string; isDefault: boolean };

const MAX = 3;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Cuentas bancarias de la vendedora (hasta 3): agregar, editar, eliminar y elegir la principal. */
export function BankAccountsManager({ accounts, defaultHolder, defaultEmail }: { accounts: AccountView[]; defaultHolder: string; defaultEmail: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<FormState | null>(null);
  const [removing, setRemoving] = useState<AccountView | null>(null);
  const [busy, startTransition] = useTransition();
  const [listError, setListError] = useState<string | null>(null);

  const blank = (): FormState => ({ bank: "", accountType: "", accountNumber: "", holderName: defaultHolder, holderRut: "", email: defaultEmail, isDefault: accounts.length === 0 });

  const makeDefault = (id: string) => {
    setListError(null);
    startTransition(async () => {
      const result = await setDefaultBankAccountAction(id);
      if (!result.ok) return setListError(result.message);
      toast.success("Listo, esa es ahora tu cuenta principal");
      router.refresh();
    });
  };

  const confirmRemove = () => {
    if (!removing) return;
    const id = removing.id;
    startTransition(async () => {
      const result = await removeBankAccountAction(id);
      setRemoving(null);
      if (!result.ok) return setListError(result.message);
      toast.success("Cuenta eliminada");
      router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      {listError && <Notice tone="error">{listError}</Notice>}

      {accounts.length === 0 ? (
        <Card className="text-center">
          <Landmark className="mx-auto size-14 text-gold-deep" strokeWidth={1.1} aria-hidden />
          <p className="mt-3 text-[1.1875rem] leading-relaxed text-ink">Aún no tienes una cuenta guardada.</p>
          <p className="mt-1 text-[1.0625rem] leading-relaxed text-ink/80">Agrégala una sola vez y podrás retirar tu dinero cuando quieras.</p>
        </Card>
      ) : (
        <ul className="space-y-4">
          {accounts.map((a) => (
            <li key={a.id}>
              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-serif text-[1.375rem] leading-snug text-ink">{a.bank}</h2>
                    <p className="mt-1 text-[1.0625rem] text-ink/85">
                      {accountTypeLabels[a.accountType]} · {a.accountNumberMasked}
                    </p>
                    <p className="text-[1.0625rem] text-ink/85">{a.holderName}</p>
                    <p className="text-[1rem] text-ink/70">RUT {a.holderRut}</p>
                  </div>
                  {a.isDefault && <StatusPill tone="ok">Principal</StatusPill>}
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <BigButton variant="outline" className="min-h-[3.25rem]" onClick={() => setEditing({ id: a.id, bank: a.bank, accountType: a.accountType, accountNumber: "", holderName: a.holderName, holderRut: a.holderRut, email: a.email, isDefault: a.isDefault })} aria-label={`Editar la cuenta de ${a.bank}`}>
                    <Pencil aria-hidden strokeWidth={1.4} /> Editar
                  </BigButton>
                  {!a.isDefault && (
                    <BigButton variant="outline" className="min-h-[3.25rem]" disabled={busy} onClick={() => makeDefault(a.id)}>
                      <Star aria-hidden strokeWidth={1.4} /> Hacer principal
                    </BigButton>
                  )}
                  <BigButton variant="danger" className="min-h-[3.25rem] sm:col-span-2" disabled={busy} onClick={() => setRemoving(a)} aria-label={`Eliminar la cuenta de ${a.bank}`}>
                    <Trash2 aria-hidden strokeWidth={1.4} /> Eliminar
                  </BigButton>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {accounts.length < MAX ? (
        <BigButton huge onClick={() => setEditing(blank())}>
          <Plus aria-hidden strokeWidth={1.5} /> Agregar una cuenta
        </BigButton>
      ) : (
        <p className="text-center text-[1.0625rem] leading-relaxed text-ink/80">Ya tienes {MAX} cuentas, que es el máximo. Para agregar otra, elimina una.</p>
      )}

      <Dialog.Root open={Boolean(editing)} onOpenChange={(o) => !o && !busy && setEditing(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px]" />
          <Dialog.Content
            data-lenis-prevent
            className="fixed inset-x-0 bottom-0 z-50 max-h-[94dvh] overflow-y-auto rounded-t-[6px] bg-cream px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] focus:outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[34rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[3px] sm:px-8"
          >
            {editing && <AccountForm key={editing.id ?? "new"} initial={editing} onDone={() => { setEditing(null); router.refresh(); }} onCancel={() => setEditing(null)} />}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={Boolean(removing)} onOpenChange={(o) => !o && !busy && setRemoving(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px]" />
          <Dialog.Content className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-md -translate-y-1/2 rounded-[3px] bg-cream p-6 focus:outline-none">
            <Dialog.Title className="font-serif text-[1.625rem] leading-tight text-ink">
              ¿Eliminar esta <em className="text-bronze">cuenta</em>?
            </Dialog.Title>
            <Dialog.Description className="mt-3 text-[1.0625rem] leading-relaxed text-ink/85">
              {removing ? `${removing.bank}, ${accountTypeLabels[removing.accountType].toLowerCase()} ${removing.accountNumberMasked}. ` : ""}
              Si tienes un retiro en proceso, igual se depositará en ella.
            </Dialog.Description>
            <div className="mt-6 grid gap-3">
              <BigButton variant="danger" onClick={confirmRemove} disabled={busy}>
                {busy ? <Spinner /> : <Trash2 aria-hidden strokeWidth={1.4} />} Sí, eliminar
              </BigButton>
              <Dialog.Close asChild>
                <BigButton variant="outline" disabled={busy}>
                  No, volver
                </BigButton>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function AccountForm({ initial, onDone, onCancel }: { initial: FormState; onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const editing = Boolean(initial.id);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.bank) e.bank = "Elige tu banco.";
    if (!form.accountType) e.accountType = "Elige el tipo de cuenta.";
    const digits = form.accountNumber.replace(/[\s.-]/g, "");
    if (!(editing && !digits) && !/^\d{6,20}$/.test(digits)) e.accountNumber = "Revisa el número de cuenta: son solo números, entre 6 y 20.";
    if (form.holderName.trim().length < 3) e.holderName = "Escribe el nombre completo de la titular de la cuenta.";
    if (!isValidRut(form.holderRut)) e.holderRut = "Este RUT no es válido. ¿Lo revisas?";
    if (!emailPattern.test(form.email.trim())) e.email = "Revisa el correo, parece incompleto.";
    return e;
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const found = validate();
    setFormError(null);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    startTransition(async () => {
      const result = await saveBankAccountAction({
        id: initial.id,
        bank: form.bank,
        accountType: form.accountType as keyof typeof accountTypeLabels,
        accountNumber: form.accountNumber,
        holderName: form.holderName,
        holderRut: form.holderRut,
        email: form.email,
        isDefault: form.isDefault,
      });
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setFormError(result.errors ? null : result.message);
        return;
      }
      toast.success(editing ? "Cuenta actualizada" : "Cuenta guardada");
      onDone();
    });
  };

  const f = (name: keyof FormState) => ({ id: `${uid}-${name}`, "aria-invalid": errors[name] ? (true as const) : undefined, "aria-describedby": errors[name] ? `${uid}-${name}-error` : undefined });

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <Dialog.Title className="font-serif text-[1.75rem] leading-tight text-ink">
          {editing ? (
            <>
              Editar <em className="text-bronze">cuenta</em>
            </>
          ) : (
            <>
              Agregar una <em className="text-bronze">cuenta</em>
            </>
          )}
        </Dialog.Title>
        <button type="button" onClick={onCancel} aria-label="Cerrar" className="-mt-2 -mr-3 flex size-12 shrink-0 items-center justify-center text-ink/70 hover:text-ink">
          <X className="size-6" strokeWidth={1.4} aria-hidden />
        </button>
      </div>
      <Dialog.Description className="text-[1.0625rem] leading-relaxed text-ink/80">Aquí te depositaremos tu dinero. Revisa que los datos estén bien escritos.</Dialog.Description>

      {formError && <Notice tone="error">{formError}</Notice>}

      <BigField label="Banco" htmlFor={`${uid}-bank`} error={errors.bank}>
        <BigSelect {...f("bank")} value={form.bank} onChange={(e) => set("bank", e.target.value)}>
          <option value="">Elige tu banco</option>
          {chileanBanks.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
          {form.bank && !(chileanBanks as readonly string[]).includes(form.bank) && <option value={form.bank}>{form.bank}</option>}
        </BigSelect>
      </BigField>

      <BigField label="Tipo de cuenta" htmlFor={`${uid}-accountType`} error={errors.accountType}>
        <BigSelect {...f("accountType")} value={form.accountType} onChange={(e) => set("accountType", e.target.value)}>
          <option value="">Elige el tipo</option>
          {Object.entries(accountTypeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </BigSelect>
      </BigField>

      <BigField label="Número de cuenta" htmlFor={`${uid}-accountNumber`} error={errors.accountNumber} hint={editing ? "Déjalo vacío si el número no cambia." : "Solo números, sin puntos ni guiones. En la cuenta RUT es tu RUT sin el dígito verificador."}>
        <BigInput {...f("accountNumber")} inputMode="numeric" autoComplete="off" placeholder={editing ? "Sin cambios" : "Ej: 123456789"} value={form.accountNumber} onChange={(e) => set("accountNumber", e.target.value)} />
      </BigField>

      <BigField label="Nombre de la titular" htmlFor={`${uid}-holderName`} error={errors.holderName} hint="Como aparece en tu banco.">
        <BigInput {...f("holderName")} autoComplete="name" value={form.holderName} onChange={(e) => set("holderName", e.target.value)} />
      </BigField>

      <BigField label="RUT de la titular" htmlFor={`${uid}-holderRut`} error={errors.holderRut}>
        <BigInput {...f("holderRut")} autoComplete="off" placeholder="12.345.678-9" value={form.holderRut} onChange={(e) => set("holderRut", e.target.value.length > 3 ? formatRut(e.target.value) : e.target.value)} />
      </BigField>

      <BigField label="Correo para el comprobante" htmlFor={`${uid}-email`} error={errors.email} hint="Ahí te avisaremos cuando depositemos.">
        <BigInput {...f("email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={form.email} onChange={(e) => set("email", e.target.value)} />
      </BigField>

      <label className="flex cursor-pointer items-center gap-4 rounded-[3px] border-[1.5px] border-beige bg-ivory p-4">
        <input type="checkbox" checked={form.isDefault} onChange={(e) => set("isDefault", e.target.checked)} className="size-7 shrink-0 accent-[#87674a]" />
        <span className="text-[1.0625rem] text-ink">Usar como mi cuenta principal</span>
      </label>

      <div className="grid gap-3 pt-1">
        <BigButton type="submit" huge disabled={pending} aria-busy={pending}>
          {pending ? <Spinner /> : null}
          {pending ? "Guardando…" : "Guardar cuenta"}
        </BigButton>
        <BigButton variant="ghost" onClick={onCancel} disabled={pending}>
          Cancelar
        </BigButton>
      </div>
    </form>
  );
}
