import type { AuditEntry } from "@/server/types";
import { Panel } from "./kit";

const ACTIONS: Record<string, string> = {
  "product.save": "Guardó la ficha",
  "product.create": "Creó el producto",
  "product.update": "Editó la ficha",
  "product.archive": "Archivó el producto",
  "product.restore": "Restauró el producto",
  "product.duplicate": "Duplicó el producto",
  "product.quick_update": "Edición rápida",
  "stock.adjust": "Ajustó el stock",
  "discount.save": "Guardó el descuento",
  "discount.create": "Creó el descuento",
  "discount.update": "Editó el descuento",
  "discount.delete": "Eliminó el descuento",
  "settings.save": "Guardó los ajustes",
};

function describe(e: AuditEntry) {
  const m = (e.meta ?? {}) as Record<string, unknown>;
  const bits: string[] = [];
  if (typeof m.option === "string" && m.option !== "_") bits.push(`opción ${m.option}`);
  if (typeof m.delta === "number") bits.push(`${m.delta > 0 ? "+" : ""}${m.delta}`);
  if (typeof m.reason === "string" && m.reason) bits.push(`motivo: ${m.reason}`);
  if (typeof m.stock === "number" && !("reason" in m && false)) bits.push(`quedó en ${m.stock}`);
  if (typeof m.price === "number") bits.push(`precio ${m.price.toLocaleString("es-CL")}`);
  if (typeof m.status === "string") bits.push(`estado ${m.status}`);
  return bits.join(" · ");
}

/** Lista de entradas de auditoría de una entidad. */
export function HistoryList({ title, entries, empty }: { title: string; entries: AuditEntry[]; empty: string }) {
  return (
    <Panel title={title}>
      {entries.length === 0 ? (
        <p className="text-[0.8125rem] text-taupe">{empty}</p>
      ) : (
        <ol className="divide-y divide-line/70 text-[0.8125rem]">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
              <span>
                <span className="text-ink">{ACTIONS[e.action] ?? e.action}</span>
                {describe(e) && <span className="text-taupe"> · {describe(e)}</span>}
              </span>
              <span className="text-[0.75rem] text-taupe">
                {e.actor} · {new Date(e.at).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" })}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
