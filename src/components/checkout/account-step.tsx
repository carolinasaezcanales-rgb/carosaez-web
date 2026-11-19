"use client";

/**
 * Cuenta dentro del checkout (agente CUENTAS). Dos piezas que se montan en checkout-form.tsx:
 *  - <AccountStep />        sobre el correo: «¿Ya tienes cuenta? Ingresa con un código» + «Crear mi cuenta…».
 *    Al verificar el código se autocompletan correo, nombre, celular y RUT (solo campos vacíos) y la dirección predeterminada.
 *  - <SavedAddressPicker /> al inicio de «Entrega»: elegir una dirección guardada o «Usar otra».
 * La compra como invitada sigue permitida; los pedidos se asocian al cliente por correo en el servidor.
 */
import { MapPin, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { LoginDialog } from "@/components/account/login-dialog";
import type { LoginSuccess } from "@/components/account/otp-login";
import { useSignOut } from "@/components/account/use-sign-out";
import { RadioCard } from "@/components/checkout/radio-card";
import { formatMobile, formatRut, regionLabel } from "@/lib/chile";
import { getMyProfileAction } from "@/server/auth/customer-actions";
import type { CustomerProfile, SavedAddress } from "@/server/auth/customer-types";
import { useCheckout } from "@/stores/checkout";
import { useCustomer } from "@/stores/customer";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Completa solo lo que esté vacío; nunca pisa lo que la persona ya escribió. */
function applyProfile(profile: CustomerProfile, { withAddress }: { withAddress: boolean }) {
  const { draft, updateDraft } = useCheckout.getState();
  const patch: Partial<typeof draft> = {};
  if (!draft.email.trim()) patch.email = profile.email;
  if (!draft.firstName.trim() && profile.firstName) patch.firstName = profile.firstName;
  if (!draft.lastName.trim() && profile.lastName) patch.lastName = profile.lastName;
  if (!draft.phone.trim() && profile.phone) patch.phone = formatMobile(profile.phone);
  if (!draft.rut.trim() && profile.rut) patch.rut = formatRut(profile.rut);
  if (withAddress && !draft.address.trim()) {
    const preferred = profile.addresses.find((a) => a.default) ?? profile.addresses[0];
    if (preferred) Object.assign(patch, addressPatch(preferred));
  }
  if (Object.keys(patch).length) updateDraft(patch);
}

function addressPatch(a: SavedAddress) {
  return {
    region: a.region,
    comuna: a.comuna,
    address: a.address,
    apartment: a.apartment ?? "",
    notes: a.notes ?? "",
    shippingRate: null, // la cotización depende de la comuna: se vuelve a calcular
  };
}

export function AccountStep() {
  const status = useCustomer((state) => state.status);
  const sessionEmail = useCustomer((state) => state.email);
  const profile = useCustomer((state) => state.profile);
  const email = useCheckout((state) => state.draft.email);
  const [open, setOpen] = useState(false);
  const [startWithCode, setStartWithCode] = useState(false);
  const [wantsAccount, setWantsAccount] = useState(false);
  const loadingProfile = useRef(false);
  const autofilled = useRef(false);
  const { signOut, pending: signingOut } = useSignOut(() => {
    autofilled.current = false;
  });

  const validEmail = emailPattern.test(email.trim());

  // Con sesión abierta (ya antes de entrar al checkout): trae el perfil y autocompleta una vez.
  useEffect(() => {
    if (status !== "auth" || profile || loadingProfile.current) return;
    loadingProfile.current = true;
    void getMyProfileAction()
      .then((loaded) => loaded && useCustomer.getState().setProfile(loaded))
      .finally(() => {
        loadingProfile.current = false;
      });
  }, [status, profile]);

  useEffect(() => {
    if (status === "auth" && profile && !autofilled.current) {
      autofilled.current = true;
      applyProfile(profile, { withAddress: true });
    }
  }, [status, profile]);

  // «Crear mi cuenta» marcado con el correo aún incompleto: espera a que esté escrito y recién ahí envía el código.
  useEffect(() => {
    if (!wantsAccount || open || status === "auth" || !validEmail) return;
    const timer = window.setTimeout(() => {
      setStartWithCode(true);
      setOpen(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [wantsAccount, open, status, validEmail, email]);

  const onSuccess = useCallback((result: LoginSuccess) => {
    setOpen(false);
    setWantsAccount(false);
    if (result.profile) {
      useCustomer.getState().setProfile(result.profile);
      autofilled.current = true;
      // Tras verificar, el correo queda el de la cuenta (es el que se verificó).
      useCheckout.getState().updateDraft({ email: result.email });
      applyProfile(result.profile, { withAddress: true });
    }
    toast(result.isNew ? "Tu cuenta está lista. Completamos lo que pudimos." : "Ingresaste a tu cuenta. Completamos tus datos.");
  }, []);

  const openDialog = (withCode: boolean) => {
    setStartWithCode(withCode);
    setOpen(true);
  };

  if (status === "unknown") return <div aria-hidden className="mb-6 h-[5.5rem]" />;

  return (
    <div className="mb-6 rounded-[3px] border border-line bg-ivory/50 px-5 py-4">
      {status === "auth" ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[0.8125rem]">
          <p className="flex items-center gap-2.5 text-ink">
            <UserRound className="size-4 shrink-0 text-bronze" strokeWidth={1.2} />
            <span>
              Compras con tu cuenta <strong className="font-medium break-all">{sessionEmail}</strong>
            </span>
          </p>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="eyebrow text-[0.5625rem] text-taupe underline decoration-beige underline-offset-4 transition-colors hover:text-ink disabled:opacity-50"
          >
            No soy yo · Salir
          </button>
        </div>
      ) : (
        <>
          <p className="text-[0.8125rem] text-ink/85">
            ¿Ya tienes cuenta?{" "}
            <button
              type="button"
              onClick={() => openDialog(false)}
              className="text-bronze underline decoration-gold underline-offset-4 transition-colors hover:text-ink"
            >
              Ingresa con un código
            </button>
          </p>
          <label className="mt-3 flex cursor-pointer items-center gap-3 text-[0.8125rem] text-ink/85">
            <input
              type="checkbox"
              checked={wantsAccount}
              onChange={(event) => {
                const checked = event.target.checked;
                setWantsAccount(checked);
                if (checked && validEmail) openDialog(true);
              }}
              className="size-4 shrink-0 cursor-pointer accent-bronze"
            />
            Crear mi cuenta para comprar más rápido
          </label>
          {wantsAccount && !validEmail && (
            <p role="status" className="mt-2 pl-7 text-[0.75rem] text-taupe">
              Escribe tu correo aquí abajo y te enviamos un código para confirmarlo.
            </p>
          )}
          <p className="mt-2 pl-7 text-[0.6875rem] text-taupe">Opcional: también puedes comprar como invitada.</p>
        </>
      )}

      <LoginDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setWantsAccount(false);
        }}
        initialEmail={validEmail ? email.trim() : ""}
        startWithCode={startWithCode && validEmail}
        onSuccess={onSuccess}
        title={wantsAccount ? "Crea tu cuenta" : "Ingresa con un código"}
        description="Confirma tu correo con un código de 6 dígitos. Tu compra y lo que ya escribiste quedan tal cual."
      />
    </div>
  );
}

/** Selector de direcciones guardadas para «Entrega». Solo aparece con sesión y al menos una dirección. */
export function SavedAddressPicker() {
  const status = useCustomer((state) => state.status);
  const profile = useCustomer((state) => state.profile);
  const draft = useCheckout((state) => state.draft);
  const updateDraft = useCheckout((state) => state.updateDraft);

  if (status !== "auth" || !profile || profile.addresses.length === 0) return null;

  const matching = profile.addresses.find(
    (a) => a.region === draft.region && a.comuna === draft.comuna && a.address === draft.address && (a.apartment ?? "") === draft.apartment,
  );
  const selected = matching?.id ?? "otra";

  const choose = (id: string) => {
    if (id === "otra") {
      updateDraft({ region: "", comuna: "", address: "", apartment: "", notes: "", shippingRate: null });
      window.setTimeout(() => document.getElementById("checkout-region")?.focus(), 0);
      return;
    }
    const found = profile.addresses.find((a) => a.id === id);
    if (found) updateDraft(addressPatch(found));
  };

  return (
    <fieldset className="mb-7">
      <legend className="eyebrow mb-3 text-[0.625rem] text-taupe">Tus direcciones guardadas</legend>
      <div className="grid gap-3">
        {profile.addresses.map((a) => (
          <RadioCard
            key={a.id}
            name="saved-address"
            value={a.id}
            checked={selected === a.id}
            onChange={choose}
            title={a.label || a.address}
            description={`${a.label ? `${a.address}${a.apartment ? `, ${a.apartment}` : ""} · ` : ""}${a.comuna}, ${regionLabel(a.region) || a.region}`}
            icon={<MapPin strokeWidth={1.2} />}
            aside={a.default ? <span className="eyebrow text-[0.5rem] text-gold-deep">Predeterminada</span> : undefined}
          />
        ))}
        <RadioCard
          name="saved-address"
          value="otra"
          checked={selected === "otra"}
          onChange={choose}
          title="Usar otra dirección"
          description="Completa los datos abajo."
          icon={<MapPin strokeWidth={1.2} />}
        />
      </div>
    </fieldset>
  );
}
