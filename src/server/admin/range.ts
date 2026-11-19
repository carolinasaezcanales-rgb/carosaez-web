/** Rango de fechas del panel (días de America/Santiago) y su periodo anterior equivalente. */
import { daysBetween, santiagoDay } from "@/server/repos/domain";

export type RangeKey = "hoy" | "7d" | "30d" | "90d" | "custom";
export type DateRange = {
  key: RangeKey;
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  days: number;
  label: string;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function shift(day: string, delta: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

const fmt = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short" });
const human = (day: string) => fmt.format(new Date(`${day}T12:00:00Z`)).replace(".", "");

/** Llamar solo desde código dinámico (tras leer la sesión): usa la hora actual. */
export function resolveRange(input: { rango?: string; desde?: string; hasta?: string }): DateRange {
  const today = santiagoDay(new Date());
  let key = (["hoy", "7d", "30d", "90d", "custom"].includes(input.rango ?? "") ? input.rango : "30d") as RangeKey;
  let from = today;
  let to = today;
  if (key === "custom" && input.desde && input.hasta && DAY.test(input.desde) && DAY.test(input.hasta)) {
    from = input.desde <= input.hasta ? input.desde : input.hasta;
    to = input.desde <= input.hasta ? input.hasta : input.desde;
    if (daysBetween(from, to, 400).length >= 400) from = shift(to, -399);
    if (to > today) to = today;
    if (from > to) from = to;
  } else {
    if (key === "custom") key = "30d";
    const span = key === "hoy" ? 1 : key === "7d" ? 7 : key === "90d" ? 90 : 30;
    from = shift(today, -(span - 1));
    to = today;
  }
  const days = daysBetween(from, to).length;
  const prevTo = shift(from, -1);
  const prevFrom = shift(prevTo, -(days - 1));
  const label = from === to ? human(from) : `${human(from)} – ${human(to)}`;
  return { key, from, to, prevFrom, prevTo, days, label };
}
