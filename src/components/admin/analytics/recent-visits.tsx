import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatDate } from "@/components/admin/ui/format";
import { Panel } from "@/components/admin/ui/page-header";
import { countryName, deviceLabel, regionLabel, visitDate } from "@/server/analytics/visits";
import type { VisitEvent } from "@/server/types";

export function placeOf(e: VisitEvent) {
  return [e.city, e.region ? regionLabel(e.region) : "", e.country ? countryName(e.country) : ""].filter(Boolean).join(", ") || "—";
}

/** Últimas visitas con IP enmascarada. */
export function RecentVisits({ events }: { events: VisitEvent[] }) {
  return (
    <Panel title="Últimas 50 visitas" description="Cada fila es una página vista. La IP se muestra enmascarada." bodyClassName="p-0">
      {events.length === 0 ? (
        <EmptyState className="py-10" title="Aún no hay visitas" description="Cuando alguien navegue por la tienda aparecerá aquí." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-176 text-[0.8125rem]">
            <caption className="sr-only">Últimas visitas</caption>
            <thead>
              <tr className="border-b border-line text-left text-[0.6875rem] text-taupe">
                {["Hora", "Página", "Fuente", "Lugar", "Dispositivo", "IP"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2.5 font-normal first:pl-5 last:pr-5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={`${e.day}${e.sk}`} className="border-b border-line/60 align-top last:border-0">
                  <td className="tnum whitespace-nowrap py-2.5 pr-4 pl-5 text-taupe">{formatDate(visitDate(e.day, e.sk).toISOString())}</td>
                  <td className="max-w-56 truncate px-4 py-2.5 text-ink" title={e.path}>{e.path}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-ink">
                    {e.medium === "interno" ? <span className="text-taupe">Navegación interna</span> : e.source}
                    {e.sellerSlug && <span className="ml-1.5 text-[0.6875rem] text-bronze">vía {e.sellerSlug}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-ink">{placeOf(e)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-taupe">
                    {deviceLabel(e.device)}
                    {e.browser ? ` · ${e.browser}` : ""}
                  </td>
                  <td className="tnum whitespace-nowrap py-2.5 pr-5 pl-4 text-taupe">{e.ipMasked || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
