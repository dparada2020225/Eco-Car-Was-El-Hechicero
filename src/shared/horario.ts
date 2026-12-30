/**
 * Entiende el horario que el dueño escribe en Ajustes ("Lunes a viernes: 8:00 a. m. a 6:00 p. m.") para el
 * letrero de abierto o cerrado de la página pública. Si algo no se entiende, no se muestra letrero: mejor nada que un dato falso.
 */
const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const NOMBRES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MINUTO = 60_000;
const DIA = 1440 * MINUTO;
/** Guatemala no cambia de hora: siempre UTC-6 */
const DESFASE = 6 * 60 * MINUTO;

/** Un turno por día (0 = domingo), en minutos desde medianoche; null = cerrado */
export type Semana = ({ abre: number; cierra: number } | null)[];

const limpiar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function minutos(hora: string, min: string | undefined, mitad: string | undefined): number | null {
  let h = Number(hora);
  const m = Number(min ?? 0);
  if (m > 59 || h > 24 || (mitad && (h < 1 || h > 12))) return null;
  if (mitad === "p" && h < 12) h += 12;
  if (mitad === "a" && h === 12) h = 0;
  return h * 60 + m;
}

function diasDe(texto: string): number[] | null {
  if (/todos los dias/.test(texto)) return [0, 1, 2, 3, 4, 5, 6];
  const hallados = [...texto.matchAll(new RegExp(DIAS.join("|"), "g"))].map((x) => DIAS.indexOf(x[0]));
  if (!hallados.length) return null;
  const [desde, hasta] = hallados;
  if (hallados.length === 2 && desde !== undefined && hasta !== undefined && /[a-z]\s+a\s+[a-z]/.test(texto)) {
    const dias = [desde];
    for (let d = desde; d !== hasta; ) dias.push((d = (d + 1) % 7));
    return dias;
  }
  return hallados;
}

export function leerHorario(texto: string): Semana | null {
  const semana: Semana = Array(7).fill(null);
  let algo = false;
  for (const linea of texto.split("\n").map(limpiar)) {
    if (!linea.trim()) continue;
    const corte = linea.search(/:\s|\d/);
    const dias = diasDe(corte < 0 ? linea : linea.slice(0, corte));
    if (!dias) return null;
    if (/cerrado/.test(linea)) {
      for (const d of dias) semana[d] = null;
      continue;
    }
    const horas = [...linea.slice(corte).matchAll(/(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?\s?m)?/g)];
    if (horas.length !== 2) return null;
    const [abre, cierra] = horas.map((h) => minutos(h[1] ?? "", h[2], h[3]));
    if (abre == null || cierra == null || cierra <= abre) return null;
    for (const d of dias) semana[d] = { abre, cierra };
    algo = true;
  }
  return algo ? semana : null;
}

const hora = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "a" : "p"}. m.`;

export interface EstadoLetrero {
  abierto: boolean;
  /** "Cierra a las 6:00 p. m." / "Abre mañana a las 7:00 a. m." */
  detalle: string;
  /** Hasta cuándo vale (ms) */
  hasta: number;
}

export function estadoEn(semana: Semana, ahora: number): EstadoLetrero {
  const local = ahora - DESFASE;
  const medianoche = Math.floor(local / DIA) * DIA;
  const hoy = new Date(medianoche).getUTCDay();
  const minuto = (local - medianoche) / MINUTO;
  const aMs = (m: number) => medianoche + m * MINUTO + DESFASE;
  const turno = semana[hoy];
  if (turno && minuto >= turno.abre && minuto < turno.cierra) return { abierto: true, detalle: `Cierra a las ${hora(turno.cierra)}`, hasta: aMs(turno.cierra) };
  if (turno && minuto < turno.abre) return { abierto: false, detalle: `Abre hoy a las ${hora(turno.abre)}`, hasta: aMs(turno.abre) };
  for (let i = 1; i <= 7; i++) {
    const t = semana[(hoy + i) % 7];
    // A medianoche "mañana" pasa a ser "hoy"
    if (t) return { abierto: false, detalle: `Abre ${i === 1 ? "mañana" : `el ${NOMBRES[(hoy + i) % 7]}`} a las ${hora(t.abre)}`, hasta: aMs(1440) };
  }
  return { abierto: false, detalle: "", hasta: aMs(1440) };
}

/** El estado de ahora y los que siguen, para que la página cambie el letrero sola sin volver a pedir nada. */
export function proximosEstados(semana: Semana, ahora: number, cuantos = 8): EstadoLetrero[] {
  const lista: EstadoLetrero[] = [];
  for (let t = ahora; lista.length < cuantos; ) {
    const e = estadoEn(semana, t);
    lista.push(e);
    t = e.hasta;
  }
  return lista;
}
