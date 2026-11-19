"use client";

import { Check, LoaderCircle, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { getRegion, regionLabel, regions } from "@/lib/chile";
import { getMyProfileAction, removeAddressAction, saveAddressAction } from "@/server/auth/customer-actions";
import type { SavedAddress } from "@/server/auth/customer-types";

type Draft = { id?: string; label: string; region: string; comuna: string; address: string; apartment: string; notes: string; default: boolean };
const empty = (first: boolean): Draft => ({ label: "", region: "", comuna: "", address: "", apartment: "", notes: "", default: first });

export function AddressManager({ initial }: { initial: SavedAddress[] }) {
  const uid = useId();
  const [addresses, setAddresses] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  const reload = async () => {
    const profile = await getMyProfileAction();
    if (profile) setAddresses(profile.addresses);
  };

  const open = (next: Draft) => {
    setErrors({});
    setMessage(null);
    setDraft(next);
    window.setTimeout(() => formRef.current?.querySelector<HTMLInputElement>("input,select")?.focus(), 50);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    startTransition(async () => {
      const result = await saveAddressAction({
        id: draft.id,
        label: draft.label || undefined,
        region: draft.region,
        comuna: draft.comuna,
        address: draft.address,
        apartment: draft.apartment || undefined,
        notes: draft.notes || undefined,
        default: draft.default,
      });
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.message);
        return;
      }
      await reload();
      setDraft(null);
      toast("Dirección guardada.");
    });
  };

  const remove = (id: string) =>
    startTransition(async () => {
      const result = await removeAddressAction({ id });
      if (!result.ok) {
        toast(result.message);
        return;
      }
      await reload();
      toast("Dirección eliminada.");
    });

  const makeDefault = (address: SavedAddress) =>
    startTransition(async () => {
      const result = await saveAddressAction({ ...address, default: true });
      if (!result.ok) {
        toast(result.message);
        return;
      }
      await reload();
      toast("Dirección predeterminada actualizada.");
    });

  const region = getRegion(draft?.region);
  const id = (name: string) => `${uid}-${name}`;
  const set = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current));

  return (
    <div>
      {addresses.length === 0 && !draft && (
        <p className="max-w-xl text-[0.9rem] leading-relaxed text-taupe">
          Aún no tienes direcciones guardadas. Agrega una y la usaremos para completar tu compra más rápido.
        </p>
      )}

      {addresses.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {addresses.map((address) => (
            <li key={address.id} className="flex flex-col rounded-[3px] border border-line bg-ivory/50 p-6">
              <div className="flex items-start justify-between gap-3">
                <p className="flex items-center gap-2 font-serif text-[1.15rem] text-ink">
                  <MapPin className="size-4 text-bronze" strokeWidth={1.2} />
                  {address.label || "Dirección"}
                </p>
                {address.default && (
                  <span className="eyebrow inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-gold-light/25 px-2.5 py-1 text-[0.5rem] text-gold-deep">
                    <Check className="size-3" strokeWidth={1.6} /> Predeterminada
                  </span>
                )}
              </div>
              <p className="mt-4 flex-1 text-[0.8125rem] leading-relaxed text-taupe">
                {address.address}
                {address.apartment ? `, ${address.apartment}` : ""}
                <br />
                {address.comuna}, {regionLabel(address.region) || address.region}
                {address.notes && (
                  <>
                    <br />
                    <span className="text-taupe/80 italic">{address.notes}</span>
                  </>
                )}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-[0.75rem]">
                <button
                  type="button"
                  onClick={() => open({ id: address.id, label: address.label ?? "", region: address.region, comuna: address.comuna, address: address.address, apartment: address.apartment ?? "", notes: address.notes ?? "", default: Boolean(address.default) })}
                  className="inline-flex items-center gap-1.5 text-taupe transition-colors hover:text-ink"
                >
                  <Pencil className="size-3.5" strokeWidth={1.3} /> Editar
                </button>
                {!address.default && (
                  <button type="button" disabled={pending} onClick={() => makeDefault(address)} className="inline-flex items-center gap-1.5 text-taupe transition-colors hover:text-ink disabled:opacity-50">
                    <Star className="size-3.5" strokeWidth={1.3} /> Hacer predeterminada
                  </button>
                )}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm("¿Eliminar esta dirección?")) remove(address.id);
                  }}
                  className="ml-auto inline-flex items-center gap-1.5 text-taupe transition-colors hover:text-[#a2533f] disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.3} /> Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!draft && (
        <Button variant="outline" onClick={() => open(empty(addresses.length === 0))} className="mt-8">
          <Plus strokeWidth={1.3} /> Agregar dirección
        </Button>
      )}

      {draft && (
        <form ref={formRef} onSubmit={submit} noValidate aria-label={draft.id ? "Editar dirección" : "Nueva dirección"} className="mt-8 max-w-2xl rounded-[3px] border border-line bg-ivory/60 p-6 sm:p-8">
          <h3 className="font-serif text-[1.4rem] text-ink">{draft.id ? "Editar dirección" : "Nueva dirección"}</h3>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <Field label="Nombre (opcional)" htmlFor={id("label")} error={errors.label} hint="Casa, oficina…" className="sm:col-span-2">
              <Input id={id("label")} value={draft.label} maxLength={30} onChange={(e) => set({ label: e.target.value })} placeholder="Casa" />
            </Field>
            <Field label="Región" htmlFor={id("region")} error={errors.region}>
              <Select id={id("region")} value={draft.region} onChange={(e) => set({ region: e.target.value, comuna: "" })} aria-invalid={errors.region ? true : undefined}>
                <option value="" disabled>Elige tu región</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Comuna" htmlFor={id("comuna")} error={errors.comuna}>
              <Select id={id("comuna")} value={draft.comuna} disabled={!region} onChange={(e) => set({ comuna: e.target.value })} aria-invalid={errors.comuna ? true : undefined}>
                <option value="" disabled>{region ? "Elige tu comuna" : "Primero la región"}</option>
                {region?.comunas.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Calle y número" htmlFor={id("address")} error={errors.address} className="sm:col-span-2">
              <Input id={id("address")} value={draft.address} maxLength={120} autoComplete="address-line1" onChange={(e) => set({ address: e.target.value })} placeholder="Av. Providencia 1234" aria-invalid={errors.address ? true : undefined} />
            </Field>
            <Field label="Depto., casa u oficina (opcional)" htmlFor={id("apartment")} error={errors.apartment} className="sm:col-span-2">
              <Input id={id("apartment")} value={draft.apartment} maxLength={60} autoComplete="address-line2" onChange={(e) => set({ apartment: e.target.value })} placeholder="Depto. 52" />
            </Field>
            <Field label="Indicaciones para la entrega (opcional)" htmlFor={id("notes")} error={errors.notes} className="sm:col-span-2">
              <Textarea id={id("notes")} rows={2} maxLength={240} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} className="min-h-20 resize-none" placeholder="Ej.: dejar en conserjería" />
            </Field>
          </div>
          <label className="mt-5 flex cursor-pointer items-center gap-3 text-[0.8125rem] text-ink/85">
            <input type="checkbox" checked={draft.default} onChange={(e) => set({ default: e.target.checked })} className="size-4 cursor-pointer accent-bronze" />
            Usar como mi dirección predeterminada
          </label>
          {message && (
            <p role="alert" className="mt-5 text-[0.8125rem] text-[#a2533f]">{message}</p>
          )}
          <div className="mt-7 flex flex-wrap gap-3">
            <Button type="submit" disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" strokeWidth={1.4} />} Guardar dirección
            </Button>
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={pending}>
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
