// Las fechas se guardan en UTC (ISO). El "día" del negocio se calcula en Guatemala.
export const ZONA_GT = "America/Guatemala";

const formatoDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_GT,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Día de negocio en Guatemala, formato YYYY-MM-DD. */
export function diaGuatemala(fecha: Date = new Date()): string {
  return formatoDia.format(fecha);
}

export function esDiaValido(dia: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  const d = new Date(`${dia}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia;
}

/** Suma (o resta) días a un día YYYY-MM-DD. */
export function sumarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const formatoHora = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONA_GT,
  hour: "numeric",
  minute: "2-digit",
});
const formatoFechaLarga = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONA_GT,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const formatoFechaHora = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONA_GT,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const horaGT = (iso: string) => formatoHora.format(new Date(iso));
export const fechaHoraGT = (iso: string) => formatoFechaHora.format(new Date(iso));
/** "2026-12-18" => "viernes, 18 de diciembre de 2026" */
export const diaLargo = (dia: string) => formatoFechaLarga.format(new Date(`${dia}T18:00:00Z`));
