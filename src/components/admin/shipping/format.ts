import { formatDate } from "@/components/admin/ui/format";

/**
 * Fecha de un evento del transportista. Acepta ISO, "AAAA-MM-DD HH:mm" y "DD/MM/AAAA HH:mm";
 * si no se puede interpretar se muestra tal cual (nunca "—").
 */
export function formatEventDate(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  const cl = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (cl) {
    const [, d, m, y, hh = "00", mm = "00"] = cl;
    const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}T${hh.padStart(2, "0")}:${mm}:00-03:00`;
    const out = formatDate(iso, hh === "00" && mm === "00" ? "date" : "dateTime");
    if (out !== "—") return out;
  }
  const direct = new Date(s.includes(" ") && !s.includes("T") ? s.replace(" ", "T") : s);
  if (!Number.isNaN(direct.getTime()) && /[T:]/.test(s)) return formatDate(direct.toISOString());
  if (!Number.isNaN(direct.getTime())) return formatDate(direct.toISOString(), "date");
  return s;
}
