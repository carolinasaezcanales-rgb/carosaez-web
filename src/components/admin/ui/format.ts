/** Formato de fechas/cifras del admin. Zona horaria fija: America/Santiago. */
export const TZ = "America/Santiago";

const dtf = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-CL", { timeZone: TZ, ...opts });

const formats = {
  date: dtf({ day: "2-digit", month: "short", year: "numeric" }),
  dateShort: dtf({ day: "2-digit", month: "short" }),
  time: dtf({ hour: "2-digit", minute: "2-digit", hour12: false }),
  dateTime: dtf({ day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }),
  long: dtf({ weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }),
} as const;

export type DateVariant = keyof typeof formats;

export function formatDate(value: string | undefined | null, variant: DateVariant = "dateTime") {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return formats[variant].format(d).replace(".", "");
}

const dayParts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** "YYYY-MM-DD" en hora de Santiago para un instante ISO. */
export function santiagoDay(value: string | Date) {
  return dayParts.format(typeof value === "string" ? new Date(value) : value);
}

export const nf = new Intl.NumberFormat("es-CL");
export const formatInt = (n: number) => nf.format(Math.round(n));

/** Variación porcentual; null si no hay base de comparación. */
export function pctChange(current: number, previous: number): number | null {
  if (!previous) return current ? null : 0;
  return ((current - previous) / previous) * 100;
}
