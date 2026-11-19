"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { BigField, BigInput } from "@/components/vendedoras/fields";
import { BigButton, Notice, Spinner } from "@/components/vendedoras/ui";
import { formatMobile, mobileDigits } from "@/lib/chile";
import { signOutSellerAction } from "@/server/auth/seller-actions";
import { updateProfileAction } from "@/server/sellers/portal-actions";

export function ProfileForm({ name, phone, city, email }: { name: string; phone: string; city: string; email: string }) {
  const uid = useId();
  const [form, setForm] = useState({ name, phone: mobileDigits(phone), city });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const set = (key: "name" | "phone" | "city", value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await updateProfileAction(form);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        if (!result.errors) setError(result.message);
        return;
      }
      toast.success("Tus datos quedaron guardados");
      router.refresh();
    });
  };

  const signOut = () => {
    startTransition(async () => {
      await signOutSellerAction();
      router.replace("/vendedoras");
      router.refresh();
    });
  };

  return (
    <div className="space-y-8">
      <form onSubmit={submit} noValidate className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <BigField label="Tu nombre completo" htmlFor={`${uid}-name`} error={errors.name}>
          <BigInput id={`${uid}-name`} autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} aria-invalid={errors.name ? true : undefined} />
        </BigField>
        <BigField label="Tu correo" htmlFor={`${uid}-email`} hint="Con este correo ingresas. Si necesitas cambiarlo, escríbenos.">
          <BigInput id={`${uid}-email`} value={email} readOnly disabled />
        </BigField>
        <BigField label="Tu celular" htmlFor={`${uid}-phone`} error={errors.phone}>
          <div className="flex">
            <span className="inline-flex h-14 shrink-0 items-center whitespace-nowrap rounded-l-[3px] border-[1.5px] border-r-0 border-beige bg-sand px-4 text-[1.0625rem] font-medium text-ink">+56 9</span>
            <BigInput id={`${uid}-phone`} type="tel" inputMode="numeric" autoComplete="tel-national" className="rounded-l-none" value={formatMobile(form.phone)} onChange={(e) => set("phone", e.target.value)} aria-invalid={errors.phone ? true : undefined} />
          </div>
        </BigField>
        <BigField label="Tu ciudad o comuna" htmlFor={`${uid}-city`} error={errors.city}>
          <BigInput id={`${uid}-city`} autoComplete="address-level2" value={form.city} onChange={(e) => set("city", e.target.value)} aria-invalid={errors.city ? true : undefined} />
        </BigField>
        <BigButton type="submit" huge disabled={pending} aria-busy={pending}>
          {pending ? <Spinner /> : null} Guardar mis datos
        </BigButton>
      </form>

      <div className="border-t border-line pt-6">
        <BigButton variant="outline" onClick={signOut} disabled={pending}>
          <LogOut aria-hidden strokeWidth={1.4} /> Cerrar sesión
        </BigButton>
      </div>
    </div>
  );
}
