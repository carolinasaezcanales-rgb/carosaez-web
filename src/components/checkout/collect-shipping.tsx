"use client";

import { HandCoins, House, MapPin, Store, Truck } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentProps } from "react";
import type { MapPoint } from "@/components/checkout/branch-map";
import { CourierLogo } from "@/components/checkout/courier-logo";
import { RadioCard } from "@/components/checkout/radio-card";
import { Field, Input } from "@/components/ui/field";
import { formatPrice } from "@/lib/format";
import {
  BRANCH_MAX_LENGTH,
  chilexpressCollectEstimate,
  COLLECT_COURIERS,
  collectCourierName,
  type CollectCourier,
  type CollectMode,
} from "@/lib/shipping-collect";
import { cn } from "@/lib/utils";

const BranchMap = dynamic(() => import("@/components/checkout/branch-map"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-64 w-full animate-pulse rounded-[3px] bg-sand/70 sm:h-72" />,
});

const errorText = (id: string, message?: string) =>
  message ? (
    <p id={id} role="alert" className="mt-3 text-[0.75rem] text-[#a2533f]">
      {message}
    </p>
  ) : null;

/** ¿Quién paga el envío? Pagado (en la tienda, tarifa del cotizador) o por pagar (al recibir, al courier). */
export function ShippingPaymentChoice({
  value,
  onChange,
  paidFrom,
}: {
  value: "pagado" | "por_pagar";
  onChange: (value: "pagado" | "por_pagar") => void;
  /** Envío pagado más barato para esta comuna (0 = gratis); sin dato mientras se cotiza. */
  paidFrom?: number | null;
}) {
  const paidText =
    paidFrom === 0 ? "Gratis por tu compra, con Chilexpress." : paidFrom ? `Desde ${formatPrice(paidFrom)}, junto con tu compra.` : "Lo pagas ahora, junto con tu compra.";
  return (
    <fieldset className="mb-6">
      <legend className="sr-only">¿Cómo quieres pagar el envío?</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <RadioCard
          name="shippingPayment"
          value="pagado"
          checked={value !== "por_pagar"}
          onChange={() => onChange("pagado")}
          title="Envío pagado"
          description={paidText}
          icon={<Truck strokeWidth={1.2} />}
        />
        <RadioCard
          name="shippingPayment"
          value="por_pagar"
          checked={value === "por_pagar"}
          onChange={() => onChange("por_pagar")}
          title="Envío por pagar"
          description="Chilexpress, Starken o Blue Express. Lo pagas al recibir."
          icon={<HandCoins strokeWidth={1.2} />}
        />
      </div>
    </fieldset>
  );
}

export type Branch = {
  id: string;
  courier: CollectCourier;
  name: string;
  address: string;
  comuna: string;
  lat: number;
  lng: number;
  hours?: string;
  distanceKm?: number;
  source: "chilexpress" | "openstreetmap";
};
type BranchesResponse = { branches: Branch[]; origin: { lat: number; lng: number } | null; complete: boolean };
type BranchState = { key: string; status: "ready" | "error"; data?: BranchesResponse };

const branchCache = new Map<string, BranchesResponse>();

async function fetchBranches(input: { courier: CollectCourier; region: string; comuna: string; address: string }): Promise<BranchesResponse> {
  const key = JSON.stringify(input);
  const hit = branchCache.get(key);
  if (hit) return hit;
  const response = await fetch("/api/envio/sucursales", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(String(response.status));
  const data = (await response.json()) as BranchesResponse;
  if (!Array.isArray(data.branches)) throw new Error("respuesta no válida");
  branchCache.set(key, data);
  return data;
}

async function locateBranch(input: { region: string; comuna: string; address: string }): Promise<{ lat: number; lng: number } | null> {
  try {
    const response = await fetch("/api/envio/ubicar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { point?: { lat: number; lng: number } | null };
    return data.point ?? null;
  } catch {
    return null;
  }
}

const distanceText = (km?: number) =>
  km === undefined ? "" : km < 1 ? `a ${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `a ${km.toFixed(1).replace(".", ",")} km`;

export type PickedBranch = { id: string; text: string; lat: number | null; lng: number | null };

/**
 * Envío por pagar, en orden: 1) courier (con el monto del cotizador cuando lo hay), 2) a domicilio o en sucursal,
 * 3) en sucursal, la sucursal: listado por cercanía + mapa. Chilexpress trae su red completa (API oficial); de Starken
 * y Blue Express se muestran las sucursales que tenemos ubicadas y siempre se puede escribir la propia, que se ubica
 * en el mapa.
 */
export function CollectShipping({
  region,
  comuna,
  homeAddress,
  mode,
  courier,
  branchId,
  branchLat,
  branchLng,
  chilexpressQuote,
  address,
  branchInput,
  errors,
  onCourier,
  onMode,
  onPickBranch,
  onBranchText,
  onEditAddress,
}: {
  region: string;
  comuna: string;
  /** Calle y número de la clienta: para ordenar las sucursales por cercanía. */
  homeAddress: string;
  mode: CollectMode | "";
  courier: CollectCourier | "";
  branchId: string;
  branchLat: number | null;
  branchLng: number | null;
  /** Tarifa del cotizador de Chilexpress para esta comuna (sin envío gratis): `undefined` mientras se cotiza, `null` sin dato. */
  chilexpressQuote: number | null | undefined;
  address: { name: string; lines: string[] };
  branchInput: ComponentProps<typeof Input>;
  errors: { mode?: string; courier?: string; branch?: string };
  onCourier: (courier: CollectCourier) => void;
  onMode: (mode: CollectMode) => void;
  onPickBranch: (branch: PickedBranch) => void;
  onBranchText: (text: string) => void;
  onEditAddress: () => void;
}) {
  const courierName = courier ? collectCourierName(courier) : "";
  const estimate = (forMode: CollectMode) => (chilexpressQuote ? chilexpressCollectEstimate(chilexpressQuote, forMode) : null);

  const priceCaption = (id: CollectCourier) => {
    if (id !== "chilexpress") return "Valor al recibir";
    if (chilexpressQuote === undefined) return "Calculando…";
    const value = estimate(mode || "sucursal");
    return value ? `${mode ? "" : "desde "}aprox. ${formatPrice(value)}` : "Valor al recibir";
  };

  // Sucursales cercanas (al elegir «en sucursal»).
  const branchKey = mode === "sucursal" && courier && region && comuna ? JSON.stringify({ courier, region, comuna, address: homeAddress }) : "";
  const [branchState, setBranchState] = useState<BranchState | null>(null);
  useEffect(() => {
    if (!branchKey || !courier) return;
    let cancelled = false;
    fetchBranches({ courier, region, comuna, address: homeAddress })
      .then((data) => !cancelled && setBranchState({ key: branchKey, status: "ready", data }))
      .catch(() => !cancelled && setBranchState({ key: branchKey, status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [branchKey, courier, region, comuna, homeAddress]);
  const current = branchState?.key === branchKey ? branchState : null;
  const branches = current?.data?.branches ?? [];
  const complete = current?.data?.complete ?? false;
  const loadingBranches = Boolean(branchKey) && !current;

  // Escribir la sucursal: en Starken y Blue siempre; en Chilexpress, si no está en el listado o este no cargó.
  const [writeOwn, setWriteOwn] = useState(false);
  const showManual = !complete || writeOwn || current?.status === "error" || (current?.status === "ready" && branches.length === 0);
  const [locating, setLocating] = useState(false);

  const pick = (branch: Branch) => {
    const text = `${branch.name} — ${[branch.address, branch.comuna].filter(Boolean).join(", ")}`.slice(0, BRANCH_MAX_LENGTH);
    onPickBranch({ id: branch.id, text, lat: branch.lat, lng: branch.lng });
  };

  const locateTyped = async () => {
    const text = String(branchInput.value ?? "").trim();
    if (text.length < 5 || branchId !== "manual") return;
    setLocating(true);
    const point = await locateBranch({ region, comuna, address: text });
    setLocating(false);
    if (point) onPickBranch({ id: "manual", text, lat: point.lat, lng: point.lng });
  };

  const points: MapPoint[] = [
    ...branches.map((b) => ({ id: b.id, lat: b.lat, lng: b.lng, label: `${b.name}, ${b.address}` })),
    ...(branchId === "manual" && branchLat !== null && branchLng !== null
      ? [{ id: "manual", lat: branchLat, lng: branchLng, label: "Tu sucursal" }]
      : []),
  ];

  return (
    <div>
      <div className="mb-6 flex gap-3.5 rounded-[3px] bg-sand/70 px-5 py-4 text-[0.75rem] leading-relaxed text-taupe">
        <HandCoins className="mt-0.5 size-4 shrink-0 text-bronze" strokeWidth={1.25} />
        <p>
          El envío lo pagas al recibir, directamente al courier y según su tarifa.{" "}
          <span className="text-ink">No se suma a tu compra.</span>
        </p>
      </div>

      {/* 1 · Courier */}
      <fieldset aria-describedby={errors.courier ? "checkout-collectCourier-error" : undefined}>
        <legend className="eyebrow mb-3 text-[0.625rem] text-taupe">Elige el courier</legend>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {COLLECT_COURIERS.map((option) => (
            <label
              key={option.id}
              htmlFor={`checkout-collectCourier-${option.id}`}
              className={cn(
                "relative flex h-[5.75rem] cursor-pointer flex-col items-center justify-center gap-2 rounded-[3px] border bg-white/70 px-2 transition-[border-color,box-shadow,background-color] duration-500 ease-luxe sm:h-24",
                "border-line hover:border-beige has-checked:border-ink/60 has-checked:bg-white has-checked:shadow-[0_16px_40px_-28px_rgba(59,50,42,0.55)]",
                "has-focus-visible:outline has-focus-visible:outline-1 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-deep",
                errors.courier && "border-[#b5654f]/60",
              )}
            >
              <input
                id={`checkout-collectCourier-${option.id}`}
                type="radio"
                name="collectCourier"
                value={option.id}
                checked={courier === option.id}
                onChange={() => onCourier(option.id)}
                className="peer sr-only"
              />
              <span className="grid h-10 w-full place-items-center">
                <CourierLogo id={option.id} />
              </span>
              <span
                className={cn(
                  "text-center text-[0.625rem] leading-tight tabular-nums sm:text-[0.6875rem]",
                  option.id === "chilexpress" && chilexpressQuote ? "text-ink" : "text-taupe",
                )}
              >
                {priceCaption(option.id)}
              </span>
              <span
                aria-hidden
                className="absolute top-2 right-2 grid size-4 scale-0 place-items-center rounded-full bg-ink text-cream transition-transform duration-500 ease-luxe peer-checked:scale-100"
              >
                <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M2.5 6.2 5 8.5l4.5-5" />
                </svg>
              </span>
            </label>
          ))}
        </div>
        {errorText("checkout-collectCourier-error", errors.courier)}
        {courier === "chilexpress" && chilexpressQuote ? (
          <p className="mt-3 text-[0.6875rem] leading-relaxed text-taupe">
            Monto según el cotizador de Chilexpress, con su recargo por pagar (10 % en sucursal, 15 % a domicilio). Chilexpress
            te cobra el valor final al recibir.
          </p>
        ) : courier && courier !== "chilexpress" ? (
          <p className="mt-3 text-[0.6875rem] leading-relaxed text-taupe">{courierName} te informa y cobra el valor al recibir, según su tarifa.</p>
        ) : null}
      </fieldset>

      {/* 2 · Domicilio o sucursal */}
      {courier && (
        <fieldset className="mt-6" aria-describedby={errors.mode ? "checkout-collectMode-error" : undefined}>
          <legend className="eyebrow mb-3 text-[0.625rem] text-taupe">¿Dónde lo recibes?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <RadioCard
              name="collectMode"
              value="domicilio"
              checked={mode === "domicilio"}
              onChange={() => onMode("domicilio")}
              invalid={Boolean(errors.mode)}
              title="A domicilio"
              description="En la dirección que escribiste."
              hint={courier === "chilexpress" && estimate("domicilio") ? `Aprox. ${formatPrice(estimate("domicilio")!)} al recibir` : undefined}
              icon={<House strokeWidth={1.2} />}
            />
            <RadioCard
              name="collectMode"
              value="sucursal"
              checked={mode === "sucursal"}
              onChange={() => onMode("sucursal")}
              invalid={Boolean(errors.mode)}
              title="Retiro en sucursal"
              description={`En una sucursal de ${courierName}.`}
              hint={courier === "chilexpress" && estimate("sucursal") ? `Aprox. ${formatPrice(estimate("sucursal")!)} al retirar` : undefined}
              icon={<Store strokeWidth={1.2} />}
            />
          </div>
          {errorText("checkout-collectMode-error", errors.mode)}
        </fieldset>
      )}

      {courier && mode === "domicilio" && (
        <div className="mt-5 rounded-[3px] border border-line bg-cream/60 px-5 py-4">
          <p className="eyebrow text-[0.5625rem] text-taupe">{courierName} lo lleva a</p>
          <p className="mt-2 text-[0.875rem] text-ink">{address.name}</p>
          {address.lines.map((line) => (
            <p key={line} className="text-[0.8125rem] leading-relaxed text-taupe">
              {line}
            </p>
          ))}
          <button
            type="button"
            onClick={onEditAddress}
            className="mt-3 text-[0.75rem] text-ink underline decoration-gold underline-offset-4 transition-colors hover:text-bronze"
          >
            Cambiar dirección
          </button>
        </div>
      )}

      {/* 3 · Sucursal */}
      {courier && mode === "sucursal" && (
        <div className="mt-6">
          <p className="eyebrow mb-3 text-[0.625rem] text-taupe">
            {complete ? `Sucursales ${courierName} más cercanas` : `Sucursales ${courierName} cerca de ti`}
          </p>
          <BranchMap points={points} selectedId={branchId || undefined} home={current?.data?.origin ?? null} onSelect={(id) => {
            const found = branches.find((b) => b.id === id);
            if (found) pick(found);
          }} />

          {loadingBranches && (
            <div role="status" className="mt-4 grid gap-2">
              <span className="sr-only">Buscando sucursales cercanas…</span>
              {[0, 1, 2].map((i) => (
                <div key={i} aria-hidden className="h-16 animate-pulse rounded-[3px] bg-sand/70" />
              ))}
            </div>
          )}

          {branches.length > 0 && (
            <fieldset className="mt-4" aria-describedby={errors.branch ? "checkout-collectBranch-error" : undefined}>
              <legend className="sr-only">Sucursal donde lo retiras</legend>
              <div data-lenis-prevent className="grid max-h-[22rem] gap-2 overflow-y-auto overscroll-contain pr-1">
                {branches.map((branch) => (
                  <label
                    key={branch.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-[3px] border bg-ivory/60 px-4 py-3 transition-colors duration-300",
                      "border-line hover:border-beige has-checked:border-ink/60 has-checked:bg-white",
                      "has-focus-visible:outline has-focus-visible:outline-1 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-deep",
                    )}
                  >
                    <input
                      type="radio"
                      name="collectBranchPick"
                      value={branch.id}
                      checked={branchId === branch.id}
                      onChange={() => pick(branch)}
                      className="peer sr-only"
                    />
                    <MapPin className="mt-0.5 size-4 shrink-0 text-bronze peer-checked:text-ink" strokeWidth={1.3} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="text-[0.8125rem] font-medium text-ink">{branch.name}</span>
                        <span className="shrink-0 text-[0.6875rem] text-taupe tabular-nums">{distanceText(branch.distanceKm)}</span>
                      </span>
                      <span className="block text-[0.75rem] text-taupe">{[branch.address, branch.comuna].filter(Boolean).join(", ")}</span>
                      {branch.hours && <span className="mt-0.5 block text-[0.6875rem] text-taupe/80">{branch.hours}</span>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {current?.status === "ready" && !complete && (
            <p className="mt-3 text-[0.6875rem] leading-relaxed text-taupe">
              {branches.length > 0
                ? `Mostramos las sucursales de ${courierName} que tenemos ubicadas; no son todas. Si la tuya no aparece, escríbela abajo.`
                : `Aún no tenemos ubicadas sucursales de ${courierName} cerca de ti: escribe la dirección de la tuya y la ubicamos en el mapa.`}
            </p>
          )}

          {complete && branches.length > 0 && !writeOwn && (
            <button
              type="button"
              onClick={() => setWriteOwn(true)}
              className="mt-3 text-[0.75rem] text-ink underline decoration-gold underline-offset-4 transition-colors hover:text-bronze"
            >
              ¿Prefieres otra sucursal? Escríbela
            </button>
          )}

          {showManual && !loadingBranches && (
            <Field
              label={`Dirección de la sucursal ${courierName}`}
              htmlFor="checkout-collectBranch"
              error={errors.branch}
              hint={
                locating
                  ? "Ubicándola en el mapa…"
                  : branchId === "manual" && branchLat !== null
                    ? "La ubicamos en el mapa. Revisa que el punto sea el correcto."
                    : "Calle y número (y el nombre, si lo sabes). La ubicamos en el mapa."
              }
              className="mt-5"
            >
              <Input
                {...branchInput}
                value={branchId === "manual" || !branches.some((b) => b.id === branchId) ? branchInput.value : ""}
                onChange={(event) => onBranchText(event.target.value)}
                onBlur={(event) => {
                  branchInput.onBlur?.(event);
                  void locateTyped();
                }}
                maxLength={BRANCH_MAX_LENGTH}
                autoComplete="off"
                placeholder="Ej.: Av. Providencia 2133"
              />
            </Field>
          )}
          {!showManual && errorText("checkout-collectBranch-error", errors.branch)}
        </div>
      )}
    </div>
  );
}
