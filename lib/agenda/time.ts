/**
 * Conversión entre hora de pared de una zona y un instante UTC, sin dependencias.
 *
 * Chile cambia de hora dos veces al año y las franjas que se muestran son hora
 * de pared de America/Santiago. Guardar esa hora como si fuera UTC produce
 * reuniones desplazadas una hora durante medio año, así que todo se convierte
 * aquí y se guarda como epoch.
 */

export const STUDIO_TIMEZONE = "America/Santiago";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  formatters.set(timeZone, created);
  return created;
}

export type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

/** Lee la hora de pared que un instante tiene en una zona. */
export function wallClockAt(instant: number, timeZone: string): WallClock {
  const parts = formatter(timeZone).formatToParts(new Date(instant));
  const read = (type: string) => Number(parts.find(part => part.type === type)?.value ?? "0");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour") % 24,
    minute: read("minute"),
  };
}

/** Desplazamiento de la zona, en milisegundos, para un instante dado. */
export function zoneOffset(instant: number, timeZone: string): number {
  const wall = wallClockAt(instant, timeZone);
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, 0, 0);
  const truncated = Math.floor(instant / 60000) * 60000;
  return asUtc - truncated;
}

/**
 * Instante UTC de una hora de pared.
 *
 * El desplazamiento depende del instante, y el instante depende del
 * desplazamiento, así que se itera. En el cambio de hora de primavera hay horas
 * de pared que no existen: `isValidWallClock` las descarta.
 */
export function instantFromWallClock(wall: WallClock, timeZone: string): number {
  const naive = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, 0, 0);
  let instant = naive;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const next = naive - zoneOffset(instant, timeZone);
    if (next === instant) break;
    instant = next;
  }
  return instant;
}

/** Comprueba que la hora de pared exista de verdad en esa zona. */
export function isValidWallClock(wall: WallClock, timeZone: string): boolean {
  const back = wallClockAt(instantFromWallClock(wall, timeZone), timeZone);
  return (
    back.year === wall.year &&
    back.month === wall.month &&
    back.day === wall.day &&
    back.hour === wall.hour &&
    back.minute === wall.minute
  );
}

/** Suma días de calendario sobre la hora de pared, no sobre el epoch. */
export function addDays(wall: { year: number; month: number; day: number }, days: number) {
  const shifted = new Date(Date.UTC(wall.year, wall.month - 1, wall.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** 0 = domingo, 1 = lunes. */
export function weekdayOf(wall: { year: number; month: number; day: number }): number {
  return new Date(Date.UTC(wall.year, wall.month - 1, wall.day)).getUTCDay();
}

export function parseWallTime(value: string): { hour: number; minute: number } {
  const [hour, minute] = value.split(":").map(Number);
  return { hour: hour || 0, minute: minute || 0 };
}

const MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEKDAYS_ES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Lunes 1 de octubre, 10:30 — en la zona indicada y en español. */
export function describeInstant(instant: number, timeZone: string): string {
  const wall = wallClockAt(instant, timeZone);
  const weekday = WEEKDAYS_ES[weekdayOf(wall)];
  const minute = String(wall.minute).padStart(2, "0");
  return `${weekday} ${wall.day} de ${MONTHS_ES[wall.month - 1]}, ${wall.hour}:${minute}`;
}

/** Etiqueta corta y estable para guardar junto al correo. */
export function shortInstant(instant: number, timeZone: string): string {
  const wall = wallClockAt(instant, timeZone);
  return `${wall.day} ${MONTHS_ES[wall.month - 1]} ${wall.year}, ${String(wall.hour).padStart(2, "0")}:${String(wall.minute).padStart(2, "0")} (${timeZone})`;
}

export function timeZoneAbbreviation(instant: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("es-CL", { timeZone, timeZoneName: "short" }).formatToParts(
    new Date(instant),
  );
  return parts.find(part => part.type === "timeZoneName")?.value ?? "";
}

/** La zona del navegador, validada contra Intl antes de guardarla. */
export function safeTimeZone(candidate: string | null | undefined): string {
  if (!candidate) return STUDIO_TIMEZONE;
  try {
    new Intl.DateTimeFormat("es-CL", { timeZone: candidate });
    return candidate;
  } catch {
    return STUDIO_TIMEZONE;
  }
}
