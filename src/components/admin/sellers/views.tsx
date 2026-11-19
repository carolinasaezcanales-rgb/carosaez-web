import type { ReactNode } from "react";
import { ErrorNotice } from "@/components/admin/ui/empty-state";
import { audit } from "@/server/repos/audit";
import { getProgramSettings, inviteLink } from "@/server/repos/sellers";
import { auditToView, loadOverview, loadSellerRows, loadWithdrawals } from "@/server/admin/sellers-data";
import { getGeneralCatalogStatus } from "@/server/catalog/general-catalog";
import { CatalogPanel } from "./catalog-panel";
import { Overview } from "./overview";
import { SellerFilters, SellersTable } from "./sellers-table";
import { SettingsPanel } from "./settings-panel";
import { WithdrawalQueue } from "./withdrawals";

/** Ejecuta la lectura; si falla devuelve el aviso de error (JSX fuera del try/catch). */
async function safe<T>(read: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false; error: ReactNode }> {
  try {
    return { ok: true, data: await read() };
  } catch (error) {
    return { ok: false, error: loadError(error) };
  }
}

const loadError = (error: unknown) => {
  const message = error instanceof Error ? error.message : "";
  console.error("[admin/revendedoras]", message);
  const missing = /todavía no existen/.test(message);
  return <ErrorNotice title={missing ? "Faltan las tablas del programa" : "No pudimos leer los datos"} description={missing ? message : "Intenta de nuevo en un momento."} />;
};

export async function OverviewView() {
  const r = await safe(loadOverview);
  return r.ok ? <Overview data={r.data} /> : r.error;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export async function SellersView({ q, estado }: { q: string; estado: string }) {
  const r = await safe(loadSellerRows);
  if (!r.ok) return r.error;
  const all = r.data;
  const needle = norm(q.trim());
  const rows = all.filter((row) => {
    if (estado && row.status !== estado) return false;
    if (!needle) return true;
    return norm([row.name, row.email, row.phone, row.city, row.region, row.slug].join(" ")).includes(needle);
  });
  return (
    <>
      <SellerFilters />
      <SellersTable rows={rows} filtered={Boolean(needle || estado)} total={all.length} />
    </>
  );
}

export async function WithdrawalsView() {
  const r = await safe(loadWithdrawals);
  return r.ok ? <WithdrawalQueue queue={r.data.queue} history={r.data.history} /> : r.error;
}

export async function SettingsView() {
  const r = await safe(async () => {
    const [settings, log] = await Promise.all([getProgramSettings(), audit.listByEntity("settings", "sellers", { limit: 60 })]);
    return { settings, log: auditToView(log.items) };
  });
  if (!r.ok) return r.error;
  const { settings, log } = r.data;
  const url = inviteLink(settings.inviteToken, "https://carosaez.cl");
  return (
    <SettingsPanel
      key={url}
      settings={{ enabled: settings.enabled, ratePercent: Math.round(settings.rate * 10000) / 100, minWithdrawal: settings.minWithdrawal, cookieDays: settings.cookieDays }}
      inviteUrl={url}
      audit={log}
    />
  );
}

export async function CatalogView() {
  const r = await safe(getGeneralCatalogStatus);
  return r.ok ? <CatalogPanel initial={r.data} /> : r.error;
}
