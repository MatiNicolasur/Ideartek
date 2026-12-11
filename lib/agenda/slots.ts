import {
  addDays,
  instantFromWallClock,
  isValidWallClock,
  parseWallTime,
  STUDIO_TIMEZONE,
  wallClockAt,
  weekdayOf,
} from "./time";

/**
 * Reglas de la agenda del estudio. Todo lo que un humano querría cambiar vive
 * aquí y no repartido por el código.
 */
export const agendaConfig = {
  timezone: STUDIO_TIMEZONE,
  /** Lunes a viernes. */
  workdays: [1, 2, 3, 4, 5] as number[],
  /** Duración de la reunión. */
  durationMinutes: 30,
  /** Aire entre dos reuniones para escribir notas. */
  bufferMinutes: 10,
  /** Bloques de atención, en hora de pared de Chile. */
  windows: [
    { start: "09:30", end: "13:00" },
    { start: "15:00", end: "18:30" },
  ],
  /** Con menos de esto por delante, la franja ya no se ofrece. */
  minimumNoticeHours: 12,
  /** Hasta cuántos días hacia adelante se puede agendar. */
  horizonDays: 21,
  /** Tope propio, además de lo que diga Google Calendar. */
  maxMeetingsPerDay: 4,
  /** Cómo se llama la reunión en la interfaz y en el correo. */
  label: "Reunión de 30 minutos por Google Meet",
};

export type Slot = {
  /** Instante UTC de inicio, en milisegundos. */
  start: number;
  end: number;
  dayKey: string;
  time: string;
};

export type BusyInterval = { start: number; end: number };

function minutesOfDay(value: string) {
  const { hour, minute } = parseWallTime(value);
  return hour * 60 + minute;
}

export function dayKeyOf(instant: number, timezone = agendaConfig.timezone): string {
  const wall = wallClockAt(instant, timezone);
  return `${wall.year}-${String(wall.month).padStart(2, "0")}-${String(wall.day).padStart(2, "0")}`;
}

/**
 * Franjas candidatas antes de mirar el calendario.
 *
 * Se generan por hora de pared y recién después se convierten a UTC, así que el
 * día que Chile adelanta el reloj no aparece una franja a las 09:30 que en
 * realidad ocurre a las 08:30.
 */
export function candidateSlots(now: number, options: { horizonDays?: number } = {}): Slot[] {
  const horizon = options.horizonDays ?? agendaConfig.horizonDays;
  const earliest = now + agendaConfig.minimumNoticeHours * 60 * 60 * 1000;
  const timezone = agendaConfig.timezone;
  const today = wallClockAt(now, timezone);
  const slots: Slot[] = [];

  for (let offset = 0; offset <= horizon; offset += 1) {
    const date = addDays(today, offset);
    if (!agendaConfig.workdays.includes(weekdayOf(date))) continue;

    for (const window of agendaConfig.windows) {
      const windowStart = minutesOfDay(window.start);
      const windowEnd = minutesOfDay(window.end);
      for (
        let minute = windowStart;
        minute + agendaConfig.durationMinutes <= windowEnd;
        minute += agendaConfig.durationMinutes
      ) {
        const wall = {
          year: date.year,
          month: date.month,
          day: date.day,
          hour: Math.floor(minute / 60),
          minute: minute % 60,
        };
        // La hora que no existe (salto de primavera) simplemente no se ofrece.
        if (!isValidWallClock(wall, timezone)) continue;
        const start = instantFromWallClock(wall, timezone);
        if (start < earliest) continue;
        slots.push({
          start,
          end: start + agendaConfig.durationMinutes * 60 * 1000,
          dayKey: `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`,
          time: `${String(wall.hour).padStart(2, "0")}:${String(wall.minute).padStart(2, "0")}`,
        });
      }
    }
  }

  return slots;
}

/** Une intervalos que se tocan: sin esto, un evento partido cuenta doble. */
export function mergeIntervals(intervals: BusyInterval[]): BusyInterval[] {
  const sorted = [...intervals]
    .filter(interval => Number.isFinite(interval.start) && Number.isFinite(interval.end))
    .filter(interval => interval.end > interval.start)
    .sort((a, b) => a.start - b.start);
  const merged: BusyInterval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

function overlaps(slot: Slot, busy: BusyInterval[], bufferMs: number) {
  const from = slot.start - bufferMs;
  const to = slot.end + bufferMs;
  return busy.some(interval => from < interval.end && to > interval.start);
}

export type AvailabilityOptions = {
  horizonDays?: number;
  maxPerDay?: number;
  /** Cuántos días distintos se devuelven, para no pintar tres semanas de golpe. */
  limitDays?: number;
  /**
   * Reuniones de Ideartek ya confirmadas por día.
   *
   * No se deduce del calendario ocupado: al unir intervalos contiguos, tres
   * reuniones seguidas se leen como un solo bloque y la cuota diaria nunca se
   * alcanzaría. Quién consume la cuota lo sabe la base de datos, no Google.
   */
  bookedPerDay?: Map<string, number>;
};

/**
 * Franjas realmente disponibles: candidatas menos lo ocupado, menos los días
 * que ya llegaron a su tope de reuniones.
 */
export function availableSlots(
  now: number,
  busy: BusyInterval[],
  options: AvailabilityOptions = {},
): Slot[] {
  const bufferMs = agendaConfig.bufferMinutes * 60 * 1000;
  const maxPerDay = options.maxPerDay ?? agendaConfig.maxMeetingsPerDay;
  const merged = mergeIntervals(busy);

  const kept: Slot[] = [];
  const counted = new Map<string, number>();

  for (const slot of candidateSlots(now, options)) {
    if (overlaps(slot, merged, bufferMs)) continue;
    const used = Math.max(
      options.bookedPerDay?.get(slot.dayKey) ?? 0,
      counted.get(slot.dayKey) ?? 0,
    );
    if (used >= maxPerDay) continue;
    counted.set(slot.dayKey, used + 1);
    kept.push(slot);
  }

  if (!options.limitDays) return kept;
  const days = [...new Set(kept.map(slot => slot.dayKey))].slice(0, options.limitDays);
  const allowed = new Set(days);
  return kept.filter(slot => allowed.has(slot.dayKey));
}

/**
 * ¿Esta franja es una que el estudio ofrece hoy?
 *
 * Se vuelve a generar la lista en el servidor: el navegador no decide qué horas
 * existen, solo elige entre las que se le mostraron.
 */
export function isOfferedSlot(start: number, now: number): boolean {
  return candidateSlots(now).some(slot => slot.start === start);
}

/** Agrupa franjas por día para que la interfaz pinte columnas. */
export function groupByDay(slots: Slot[]) {
  const days: { dayKey: string; slots: Slot[] }[] = [];
  for (const slot of slots) {
    const last = days[days.length - 1];
    if (last && last.dayKey === slot.dayKey) last.slots.push(slot);
    else days.push({ dayKey: slot.dayKey, slots: [slot] });
  }
  return days;
}
