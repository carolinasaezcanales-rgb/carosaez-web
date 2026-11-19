import { EmptyState } from "@/components/admin/ui/empty-state";
import { formatInt } from "@/components/admin/ui/format";
import { Panel } from "@/components/admin/ui/page-header";
import type { Row } from "@/server/analytics/visits";

/** Tabla con barra de proporción (visitantes únicos). Nunca solo color: cada fila lleva sus cifras en texto. */
export function RankTable({
  title,
  description,
  rows,
  unit = "Visitantes",
  total,
}: {
  title: string;
  description?: string;
  rows: Row[];
  unit?: string;
  /** Total para el porcentaje; por defecto, la suma de la tabla. */
  total?: number;
}) {
  const max = Math.max(...rows.map((r) => r.visitors), 1);
  const sum = total ?? rows.reduce((s, r) => s + r.visitors, 0);
  return (
    <Panel title={title} description={description} bodyClassName="p-0">
      {rows.length === 0 ? (
        <EmptyState className="py-8" title="Sin datos aún" description="Aparecerán cuando lleguen visitas con esta información." />
      ) : (
        <table className="w-full text-[0.8125rem]">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line text-left text-[0.6875rem] text-taupe">
              <th scope="col" className="px-5 py-2.5 font-normal">Nombre</th>
              <th scope="col" className="px-2 py-2.5 text-right font-normal">{unit}</th>
              <th scope="col" className="px-2 py-2.5 text-right font-normal max-sm:hidden">%</th>
              <th scope="col" className="px-5 py-2.5 text-right font-normal">Vistas</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-line/60 last:border-0">
                <td className="max-w-0 px-5 py-2.5">
                  <div className="truncate text-ink" title={r.sub ? `${r.label} · ${r.sub}` : r.label}>
                    {r.label}
                    {r.sub && <span className="ml-1.5 text-[0.6875rem] text-taupe">{r.sub}</span>}
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sand" aria-hidden>
                    <div className="h-full rounded-full bg-(--adm-chart-1)" style={{ width: `${Math.max(3, (r.visitors / max) * 100)}%` }} />
                  </div>
                </td>
                <td className="tnum px-2 py-2.5 text-right text-ink">{formatInt(r.visitors)}</td>
                <td className="tnum px-2 py-2.5 text-right text-taupe max-sm:hidden">{sum ? Math.round((r.visitors / sum) * 100) : 0}%</td>
                <td className="tnum px-5 py-2.5 text-right text-taupe">{formatInt(r.views)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
