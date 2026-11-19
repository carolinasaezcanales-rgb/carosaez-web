import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession } from "@/server/auth/admin";
import { countryName, deviceLabel, queryVisits, regionLabel, visitDate, type VisitRange } from "@/server/analytics/visits";

/** Descarga CSV del rango (solo administradores). UTF-8 con BOM y «;» para Excel es-CL. */
export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const p = req.nextUrl.searchParams.get("periodo");
  const range: VisitRange = p === "24h" || p === "30d" ? p : "7d";
  const now = new Date();
  const { events } = await queryVisits(range, now);
  events.sort((a, b) => (a.day + a.sk < b.day + b.sk ? 1 : -1));

  const esc = (v: unknown) => {
    const s = String(v ?? "");
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const header = ["fecha_hora_santiago", "pagina", "fuente", "medio", "campana", "referrer", "pais", "region", "ciudad", "dispositivo", "navegador", "sistema", "idioma", "ip_enmascarada", "visitante", "sesion", "vendedora"];
  const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "medium" });
  const lines = events.map((e) =>
    [
      fmt.format(visitDate(e.day, e.sk)),
      e.path,
      e.source,
      e.medium,
      e.campaign,
      e.referrerHost,
      e.country ? countryName(e.country) : "",
      e.region ? regionLabel(e.region) : "",
      e.city,
      deviceLabel(e.device),
      e.browser,
      e.os,
      e.lang,
      e.ipMasked,
      e.visitorId,
      e.sessionId,
      e.sellerSlug,
    ].map(esc).join(";"),
  );
  const body = "﻿" + [header.join(";"), ...lines].join("\r\n");
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="visitas-${range}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
