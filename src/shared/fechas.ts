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

/** "2026-12-17" -> [2026, 12, 17] */
function partes(dia: string): [number, number, number] {
  const [a = NaN, m = NaN, d = NaN] = dia.split("-").map(Number);
  return [a, m, d];
}

/** Suma (o resta) días a un "YYYY-MM-DD" */
export function sumarDias(dia: string, dias: number): string {
  const [a, m, d] = partes(dia);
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
  const [a, m, d] = partes(dia);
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
  const [a, m, d] = partes(dia);
  const texto = new Intl.DateTimeFormat("es-GT", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .format(new Date(Date.UTC(a, m - 1, d)))
    .replace(/[.,]/g, "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Días de "desde" a "hasta" (los dos "YYYY-MM-DD"); negativo si "hasta" ya pasó. */
export function diasEntre(desde: string, hasta: string): number {
  const ms = (d: string) => {
    const [a, m, dd] = partes(d);
    return Date.UTC(a, m - 1, dd);
  };
  return Math.round((ms(hasta) - ms(desde)) / 86_400_000);
}

/** Cómo nombrar un día cercano: "hoy", "mañana", "pasado mañana", "ayer" o "el Jue 24 dic". */
export function diaRelativo(dia: string, hoy: string): string {
  const n = diasEntre(hoy, dia);
  if (n === 0) return "hoy";
  if (n === 1) return "mañana";
  if (n === 2) return "pasado mañana";
  if (n === -1) return "ayer";
  return `el ${diaCorto(dia)}`;
}

/** Tiempo que lleva algo: "ahora", "25 min", "3 h 10 min", "1 día", "4 días". */
export function tiempoTranscurrido(desdeMs: number, ahoraMs: number): string {
  const min = Math.floor((ahoraMs - desdeMs) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `${min} min`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ${min % 60} min`;
  const dias = Math.floor(min / (24 * 60));
  return dias === 1 ? "1 día" : `${dias} días`;
}
