// Las fechas se guardan en UTC; el "día" del negocio se calcula en America/Guatemala.
export const ZONA_HORARIA = "America/Guatemala";

const formatoDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Fecha -> "YYYY-MM-DD" en hora de Guatemala */
export function diaGuatemala(fecha: Date | number = new Date()): string {
  return formatoDia.format(typeof fecha === "number" ? new Date(fecha) : fecha);
}

/** Suma (o resta) días a un "YYYY-MM-DD" */
export function sumarDias(dia: string, dias: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d + dias));
  return fecha.toISOString().slice(0, 10);
}

export function esDiaValido(dia: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  return sumarDias(dia, 0) === dia;
}

const formatoHora = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONA_HORARIA,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** "3:45 p. m." */
export function horaGuatemala(fecha: Date | number | string): string {
  return formatoHora.format(new Date(fecha));
}

const formatoFechaHora = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONA_HORARIA,
  dateStyle: "medium",
  timeStyle: "short",
});

export function fechaHoraGuatemala(fecha: Date | number | string): string {
  return formatoFechaHora.format(new Date(fecha));
}

/** "2026-12-17" -> "Jueves, 17 de diciembre de 2026" */
export function diaLargo(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  const texto = new Intl.DateTimeFormat("es-GT", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(a, m - 1, d)));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "2026-12-17" -> "Jue 17 dic" */
export function diaCorto(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  const partes = new Intl.DateTimeFormat("es-GT", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .format(new Date(Date.UTC(a, m - 1, d)))
    .replace(/[.,]/g, "");
  return partes.charAt(0).toUpperCase() + partes.slice(1);
}
