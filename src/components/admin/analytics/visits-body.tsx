import { Globe2, MousePointerClick, Smartphone, Users, Waypoints } from "lucide-react";
import { RankTable } from "@/components/admin/analytics/rank-table";
import { RecentVisits } from "@/components/admin/analytics/recent-visits";
import { VisitsChart, type SeriesPoint } from "@/components/admin/analytics/visits-chart";
import { EmptyState, ErrorNotice } from "@/components/admin/ui/empty-state";
import { formatInt } from "@/components/admin/ui/format";
import { Panel } from "@/components/admin/ui/page-header";
import { StatCard } from "@/components/admin/ui/stat-card";
import { aggregate, hourlySeries, queryVisits, VISIT_RANGES, type VisitRange } from "@/server/analytics/visits";

export const toRange = (v: string | undefined): VisitRange => (v === "24h" || v === "30d" ? v : "7d");

const pct = (n: number) => `${(n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0).replace(".", ",")}%`;

const dayShort = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short" });
const dayLong = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long" });
const atDay = (d: string) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T12:00:00Z`);


/** Contenido del panel de visitas (server component; la página ya exigió sesión de administrador). */
export async function VisitsBody({ periodo }: { periodo: Promise<string | undefined> | string | undefined }) {
  const range = toRange(await periodo);
  const now = new Date();

  let q: Awaited<ReturnType<typeof queryVisits>>;
  try {
    q = await queryVisits(range, now);
  } catch (err) {
    const missing = err instanceof Error && err.name === "ResourceNotFoundException";
    return (
      <ErrorNotice
        title={missing ? "La tabla de visitas aún no existe" : "No pudimos leer las visitas"}
        description={missing ? "Se crea junto con la infraestructura (carosaez-visits)." : "Intenta de nuevo en un momento."}
      />
    );
  }

  const hourly = range === "24h";
  const agg = aggregate(q.events, { days: hourly ? undefined : q.days });
  if (agg.totals.views === 0) {
    return (
      <Panel bodyClassName="p-0">
        <EmptyState
          icon={Globe2}
          title="Aún no hay visitas en este periodo"
          description="Las visitas empiezan a registrarse apenas alguien navega por la tienda. Si acabas de activar la medición, vuelve en unos minutos."
        />
      </Panel>
    );
  }

  const series: SeriesPoint[] = hourly
    ? hourlySeries(q.events, now).map((p) => ({
        label: `${p.day.slice(8, 10)}h`,
        detail: `${p.day.slice(6, 8)}/${p.day.slice(4, 6)} ${p.day.slice(8, 10)}:00`,
        views: p.views,
        visitors: p.visitors,
        sessions: p.sessions,
      }))
    : agg.daily.map((p) => ({
        label: dayShort.format(atDay(p.day)).replace(".", ""),
        detail: dayLong.format(atDay(p.day)).replace(".", ""),
        views: p.views,
        visitors: p.visitors,
        sessions: p.sessions,
      }));

  const t = agg.totals;
  const phrase = VISIT_RANGES.find((r) => r.key === range)!.phrase;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Visitantes únicos" value={formatInt(t.visitors)} icon={<Users className="size-4" strokeWidth={1.3} />} hint={phrase.charAt(0).toUpperCase() + phrase.slice(1)} />
        <StatCard label="Sesiones" value={formatInt(t.sessions)} icon={<Waypoints className="size-4" strokeWidth={1.3} />} hint={`${t.pagesPerSession.toFixed(1).replace(".", ",")} páginas por sesión`} />
        <StatCard label="Páginas vistas" value={formatInt(t.views)} icon={<MousePointerClick className="size-4" strokeWidth={1.3} />} />
        <StatCard label="Rebote" value={pct(t.bounceRate)} hint="Sesiones de una sola página" />
        <StatCard label="Desde móvil" value={pct(t.mobileShare)} icon={<Smartphone className="size-4" strokeWidth={1.3} />} hint="Móvil y tablet" />
      </div>

      <Panel title={hourly ? "Visitas por hora" : "Visitas por día"} description={`Hora de Santiago, ${phrase}.`}>
        <VisitsChart points={series} bars={hourly} />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <RankTable title="Fuentes de tráfico" description="Dónde empezó cada sesión." rows={agg.sources} unit="Visitantes" total={t.visitors} />
        <RankTable title="Páginas más vistas" rows={agg.pages} />
        <RankTable title="Países" rows={agg.countries} />
        <RankTable title="Regiones" rows={agg.regions} />
        <RankTable title="Ciudades" rows={agg.cities} />
        <RankTable title="Dispositivos" rows={agg.devices} />
        <RankTable title="Navegadores" rows={agg.browsers} />
        <RankTable title="Sistemas operativos" rows={agg.os} />
      </div>

      <RecentVisits events={agg.recent} />

      {q.truncated && (
        <p className="text-[0.75rem] text-taupe">El periodo tiene muchísimas visitas: se muestran las más recientes (hasta 40.000).</p>
      )}
    </div>
  );
}
