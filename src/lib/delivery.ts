/**
 * Fecha estimada de llegada del envío estándar: preparación (`policy.preparation`, 1 a 2 días hábiles) más el viaje
 * desde el despacho (3 a 5 días hábiles, ver `commerce.shippingMethods`). Cuenta días hábiles de Chile: sin sábados,
 * domingos ni feriados nacionales. Usa la fecha de Santiago y se calcula en el navegador (Cache Components no permite
 * `new Date()` en el servidor).
 */
export const PREPARATION_DAYS = [1, 2] as const;
export const TRANSIT_DAYS = [3, 5] as const;

/** Feriados nacionales de lunes a viernes, dic-2026 a dic-2027. Actualizar cada año. */
const HOLIDAYS = new Set([
  "2026-12-08",
  "2026-12-25",
  "2027-01-01",
  "2027-03-26",
  "2027-05-21",
  "2027-06-21",
  "2027-06-28",
  "2027-07-16",
  "2027-10-11",
  "2027-11-01",
  "2027-12-08",
]);

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];

/** Fecha de hoy en Santiago (AAAA-MM-DD) como mediodía UTC, para sumar días sin saltos de horario. */
function santiagoToday(now: Date) {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return new Date(`${ymd}T12:00:00Z`);
}

const isBusinessDay = (date: Date) => {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6 && !HOLIDAYS.has(date.toISOString().slice(0, 10));
};

function addBusinessDays(start: Date, days: number) {
  const date = new Date(start);
  for (let added = 0; added < days; ) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isBusinessDay(date)) added++;
  }
  return date;
}

const dayLabel = (date: Date, withMonth: boolean) =>
  `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()}${withMonth ? ` de ${MONTHS[date.getUTCMonth()]}` : ""}`;

/** «jue 12» y «mar 17 de nov» (el mes va en la primera fecha solo si cambia entre ambas). */
export function deliveryWindow(now: Date) {
  const today = santiagoToday(now);
  const from = addBusinessDays(today, PREPARATION_DAYS[0] + TRANSIT_DAYS[0]);
  const to = addBusinessDays(today, PREPARATION_DAYS[1] + TRANSIT_DAYS[1]);
  return { from: dayLabel(from, from.getUTCMonth() !== to.getUTCMonth()), to: dayLabel(to, true) };
}
