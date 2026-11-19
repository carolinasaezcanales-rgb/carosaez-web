"use client";

import { Info, Printer } from "lucide-react";
import Link from "next/link";
import { FormField, Panel, SelectInput, TextInput, Toggle } from "./kit";

export type ShipSettingsForm = {
  autoLabel: boolean;
  senderName: string;
  senderPhone: string;
  senderEmail: string;
  senderAddress: string;
  /** "" = cierre manual; "0"–"23" = hora de Chile. */
  closeHour: string;
};

/** Largo máximo que Chilexpress acepta entre calle, número y complemento. */
export const SENDER_ADDRESS_MAX = 47;

const hours = Array.from({ length: 24 }, (_, h) => h);

/** Bloque «Envíos Chilexpress» de Ajustes: etiqueta automática, remitente y cierre del retiro. */
export function ChilexpressSettings({
  ship,
  onChange,
  err,
}: {
  ship: ShipSettingsForm;
  onChange: (next: ShipSettingsForm) => void;
  err: (path: string) => string | undefined;
}) {
  const set = <K extends keyof ShipSettingsForm>(k: K, v: ShipSettingsForm[K]) => onChange({ ...ship, [k]: v });
  const len = ship.senderAddress.trim().length;
  return (
    <Panel
      title="Envíos Chilexpress"
      description="Cómo se generan las etiquetas y qué datos aparecen como remitente en cada paquete."
    >
      <div className="grid gap-6">
        <label className="flex items-start justify-between gap-4 rounded-[3px] border border-line bg-cream/40 px-4 py-3.5">
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-[0.875rem] font-medium text-ink">
              <Printer aria-hidden className="size-4 text-bronze" strokeWidth={1.3} />
              Generar la etiqueta automáticamente cuando el pago se aprueba
            </span>
            <span className="mt-1 block text-[0.75rem] leading-snug text-taupe">
              Apenas se confirma el pago, la etiqueta queda lista en el pedido para imprimirla. Si lo apagas, la generas tú con el botón «Generar etiqueta ahora».
            </span>
          </span>
          <Toggle checked={ship.autoLabel} onCheckedChange={(v) => set("autoLabel", v)} label="Generar la etiqueta automáticamente" />
        </label>

        <div>
          <p className="eyebrow text-[0.625rem] text-taupe">Remitente (quien envía)</p>
          <p className="mt-1 mb-3 text-[0.75rem] text-taupe">
            Aparece en la etiqueta y Chilexpress lo usa si hay que devolver el paquete. Si lo dejas vacío usamos los datos de la tienda.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre" htmlFor="sh-name" error={err("shipping.senderName")}>
              <TextInput id="sh-name" value={ship.senderName} placeholder="Caro Sáez Joyas" onChange={(e) => set("senderName", e.target.value)} aria-invalid={!!err("shipping.senderName")} />
            </FormField>
            <FormField label="Teléfono" htmlFor="sh-phone" error={err("shipping.senderPhone")}>
              <TextInput id="sh-phone" inputMode="tel" value={ship.senderPhone} placeholder="+56 9 1234 5678" onChange={(e) => set("senderPhone", e.target.value)} aria-invalid={!!err("shipping.senderPhone")} />
            </FormField>
            <FormField label="Correo" htmlFor="sh-email" error={err("shipping.senderEmail")}>
              <TextInput id="sh-email" type="email" value={ship.senderEmail} placeholder="hola@carosaez.cl" onChange={(e) => set("senderEmail", e.target.value)} aria-invalid={!!err("shipping.senderEmail")} />
            </FormField>
            <FormField
              label="Dirección de retiro (calle y número)"
              htmlFor="sh-addr"
              error={err("shipping.senderAddress") ?? (len > SENDER_ADDRESS_MAX ? `Tiene ${len} caracteres: Chilexpress acepta hasta ${SENDER_ADDRESS_MAX}.` : undefined)}
              hint="Donde el conductor retira los paquetes. Ej.: Av. Providencia 1234, of. 5. La comuna de origen se configura aparte."
              aside={<span className={`text-[0.6875rem] tabular-nums ${len > SENDER_ADDRESS_MAX ? "text-(--adm-bad)" : "text-taupe"}`}>{len}/{SENDER_ADDRESS_MAX}</span>}
            >
              <TextInput id="sh-addr" value={ship.senderAddress} placeholder="Av. Providencia 1234" onChange={(e) => set("senderAddress", e.target.value)} aria-invalid={!!err("shipping.senderAddress") || len > SENDER_ADDRESS_MAX} />
            </FormField>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[16rem_1fr] md:items-start">
          <FormField label="Cierre automático del retiro" htmlFor="sh-close" error={err("shipping.certificateCloseHour")}>
            <SelectInput id="sh-close" value={ship.closeHour} onChange={(e) => set("closeHour", e.target.value)}>
              <option value="">Apagado (lo cierro yo)</option>
              {hours.map((h) => (
                <option key={h} value={h}>
                  Todos los días a las {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </SelectInput>
          </FormField>
          <p className="flex gap-2 text-[0.75rem] leading-snug text-taupe md:pt-6">
            <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.4} />
            <span>
              El «retiro» agrupa todas las etiquetas del día en un certificado que le entregas al conductor de Chilexpress. Puedes cerrarlo a mano desde{" "}
              <Link href="/admin/envios" className="text-bronze underline-offset-4 hover:underline">Envíos</Link>, o dejar que se cierre solo a la hora que elijas (hora de Chile).
            </span>
          </p>
        </div>
      </div>
    </Panel>
  );
}
