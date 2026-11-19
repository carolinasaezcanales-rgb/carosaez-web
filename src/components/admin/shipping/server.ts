/** Datos de servidor para las pantallas de etiquetas (modo de la integración, remitente y revisión de direcciones). */
import { isRegionId } from "@/lib/chile";
import { getChilexpressStatus } from "@/server/shipping";
import { chilexpressCoversSnapshot } from "@/server/shipping/coverage";
import { getShippingSettings, senderProblems } from "@/server/shipping/settings";
import type { Order } from "@/server/types";
import type { Integration } from "./model";

/** Modo real de Chilexpress (prueba / producción / simulado), TCC y cotizador. La clave nunca sale del servidor. */
export function integrationInfo(): Integration {
  const st = getChilexpressStatus();
  return { mode: st.mode, tcc: st.tccConfigured, quoter: st.quoterActive };
}

export type Sender = { name: string; phone: string; email: string; address: string };

export type Check = { id: string; text: string; href?: string; hrefLabel?: string };

const WHAT: Record<string, string> = {
  nombre: "el nombre",
  "teléfono": "el teléfono",
  correo: "el correo",
  "dirección (calle y número)": "la dirección de retiro (calle y número)",
};

/** Datos del remitente que faltan, según la misma regla que usa la generación de etiquetas. En PRUEBA solo avisa: se usan datos de demostración. */
export function senderIssues(sender: Sender, mode: Integration["mode"]): Check[] {
  const demo = mode === "test" ? " (en modo prueba se usan datos de demostración)" : "";
  return senderProblems({ senderName: sender.name, senderPhone: sender.phone, senderEmail: sender.email, senderAddress: sender.address }).map((p) => ({
    id: `s-${p}`,
    text: `Falta ${WHAT[p] ?? p} del remitente${demo}.`,
    href: "/admin/ajustes",
    hrefLabel: "Ir a Ajustes",
  }));
}

/** Dudas sobre la dirección del pedido que podrían hacer fallar la etiqueta. */
export function addressIssues(order: Pick<Order, "address" | "shipment">): Check[] {
  if (order.shipment.carrier !== "chilexpress") return [];
  const a = order.address;
  const out: Check[] = [];
  if (!isRegionId(a.region) || !chilexpressCoversSnapshot(a.region, a.comuna)) {
    out.push({ id: "a-cover", text: `Chilexpress no tiene cobertura registrada en ${a.comuna || "esta comuna"}. Revisa la comuna con la clienta.` });
  }
  const full = [a.address, a.apartment].filter(Boolean).join(" ").trim();
  if (!a.address.trim()) out.push({ id: "a-empty", text: "El pedido no tiene dirección." });
  else if (!/\d/.test(a.address)) out.push({ id: "a-num", text: "La dirección no trae número de calle." });
  if (full.length > 47) out.push({ id: "a-len", text: `La dirección tiene ${full.length} caracteres; Chilexpress acepta hasta 47 entre calle, número y complemento. Se recortará en la etiqueta.` });
  return out;
}

export async function loadSenderIssues(): Promise<{ sender: Sender; issues: Check[]; autoLabel: boolean; closeHour: number | null }> {
  const sh = await getShippingSettings();
  const sender: Sender = { name: sh.senderName, phone: sh.senderPhone, email: sh.senderEmail, address: sh.senderAddress };
  return { sender, issues: senderIssues(sender, integrationInfo().mode), autoLabel: sh.autoLabel, closeHour: sh.certificateCloseHour };
}
