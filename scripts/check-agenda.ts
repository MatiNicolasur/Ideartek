/**
 * Comprobación del motor de agenda contra datos reales de Intl, sin red.
 *
 * Se ejecuta con: npm run check:agenda
 */
import assert from "node:assert/strict";
import {
  instantFromWallClock,
  isValidWallClock,
  wallClockAt,
  zoneOffset,
  safeTimeZone,
} from "../lib/agenda/time";
import { availableSlots, candidateSlots, mergeIntervals } from "../lib/agenda/slots";

const TZ = "America/Santiago";
let checks = 0;

function check(label: string, run: () => void) {
  run();
  checks += 1;
  console.log(`  ok  ${label}`);
}

const hours = (n: number) => n * 60 * 60 * 1000;

console.log("Motor de agenda · America/Santiago");

check("verano chileno usa UTC-3 y el invierno UTC-4", () => {
  // 15 de enero de 2026 y 15 de junio de 2026, ambos a las 12:00 hora de Chile.
  const summer = instantFromWallClock({ year: 2026, month: 1, day: 15, hour: 12, minute: 0 }, TZ);
  const winter = instantFromWallClock({ year: 2026, month: 6, day: 15, hour: 12, minute: 0 }, TZ);
  assert.equal(zoneOffset(summer, TZ), -3 * 3600 * 1000, "enero debería ser UTC-3");
  assert.equal(zoneOffset(winter, TZ), -4 * 3600 * 1000, "junio debería ser UTC-4");
  // El mediodía de verano ocurre tres horas antes en UTC que el de invierno.
  assert.equal(new Date(summer).getUTCHours(), 15);
  assert.equal(new Date(winter).getUTCHours(), 16);
});

check("ida y vuelta entre hora de pared e instante", () => {
  for (const month of [1, 3, 4, 6, 9, 10, 12]) {
    for (const hour of [0, 9, 12, 18, 23]) {
      const wall = { year: 2026, month, day: 15, hour, minute: 30 };
      const instant = instantFromWallClock(wall, TZ);
      const back = wallClockAt(instant, TZ);
      assert.deepEqual(
        { ...back },
        { ...wall, minute: 30 },
        `no volvió igual: ${JSON.stringify(wall)} → ${JSON.stringify(back)}`,
      );
    }
  }
});

check("el salto de primavera invalida la hora que no existe", () => {
  // Chile adelanta el reloj el primer domingo de septiembre.
  let missing = 0;
  for (let day = 1; day <= 10; day += 1) {
    for (let hour = 0; hour < 4; hour += 1) {
      const wall = { year: 2026, month: 9, day, hour, minute: 0 };
      if (!isValidWallClock(wall, TZ)) missing += 1;
    }
  }
  assert.equal(missing, 1, `se esperaba exactamente una hora inexistente, se encontraron ${missing}`);
});

check("las franjas candidatas respetan ventanas, días y preaviso", () => {
  const now = instantFromWallClock({ year: 2026, month: 10, day: 5, hour: 8, minute: 0 }, TZ);
  const slots = candidateSlots(now, { horizonDays: 14 });
  assert.ok(slots.length > 0, "debería haber franjas");

  let previous = 0;
  for (const slot of slots) {
    const wall = wallClockAt(slot.start, TZ);
    const minutes = wall.hour * 60 + wall.minute;
    const inMorning = minutes >= 9 * 60 + 30 && minutes < 13 * 60;
    const inAfternoon = minutes >= 15 * 60 && minutes < 18 * 60 + 30;
    assert.ok(inMorning || inAfternoon, `franja fuera de ventana: ${slot.time}`);
    const weekday = new Date(Date.UTC(wall.year, wall.month - 1, wall.day)).getUTCDay();
    assert.ok(weekday >= 1 && weekday <= 5, `franja en fin de semana: ${slot.dayKey}`);
    assert.ok(slot.start > now + hours(12), `franja sin preaviso suficiente: ${slot.time}`);
    assert.ok(slot.start > previous, "las franjas deben venir ordenadas");
    assert.equal(slot.end - slot.start, 30 * 60 * 1000, "cada franja dura 30 minutos");
    assert.equal(wall.minute % 30, 0, "las franjas caen en punto o media hora");
    previous = slot.start;
  }
});

check("el cambio de hora no corre las franjas", () => {
  // La semana del cambio de septiembre: todas las franjas siguen siendo 09:30
  // y 15:00 en hora de pared.
  const now = instantFromWallClock({ year: 2026, month: 9, day: 1, hour: 8, minute: 0 }, TZ);
  const slots = candidateSlots(now, { horizonDays: 10 });
  const around = slots.filter(slot => slot.dayKey >= "2026-09-04" && slot.dayKey <= "2026-09-08");
  assert.ok(around.length > 0, "la semana del cambio debería tener franjas");
  const firstOfDay = new Map<string, number>();
  for (const slot of around) {
    const wall = wallClockAt(slot.start, TZ);
    const current = firstOfDay.get(slot.dayKey);
    if (current === undefined || wall.hour * 60 + wall.minute < current) {
      firstOfDay.set(slot.dayKey, wall.hour * 60 + wall.minute);
    }
  }
  for (const [day, minutes] of firstOfDay) {
    assert.equal(minutes, 9 * 60 + 30, `el primer bloque de ${day} debería ser 09:30`);
  }
});

check("un día ocupado deja de ofrecerse", () => {
  const now = instantFromWallClock({ year: 2026, month: 10, day: 5, hour: 8, minute: 0 }, TZ);
  const all = candidateSlots(now, { horizonDays: 7 });
  assert.ok(all.length > 0, "debería haber franjas candidatas");

  // Se ocupa el primer día entero de trabajo, con sus 14 franjas reales.
  const targetDay = all[0].dayKey;
  const busy = all
    .filter(slot => slot.dayKey === targetDay)
    .map(slot => ({ start: slot.start, end: slot.end }));
  assert.ok(busy.length >= 8, "el día a ocupar debería tener varias franjas");

  const free = availableSlots(now, busy, { horizonDays: 7, maxPerDay: 14 });
  assert.ok(
    !free.some(slot => slot.dayKey === targetDay),
    `el día ocupado ${targetDay} no debería volver a ofrecerse`,
  );
  assert.ok(
    free.some(slot => slot.dayKey !== targetDay),
    "el resto de la semana debe seguir disponible",
  );

  // Un único bloque ocupado elimina su franja y las vecinas que caen en el buffer.
  // Se mide contra una línea base sin ocupación, no contra el día ya bloqueado.
  const baseline = availableSlots(now, [], { horizonDays: 7, maxPerDay: 20 });
  const firstDay = baseline.filter(slot => slot.dayKey === baseline[0].dayKey);
  const mid = firstDay[1];
  assert.ok(mid && mid.time !== firstDay[0].time, "hace falta una franja con vecina anterior");

  const withOne = availableSlots(now, [{ start: mid.start, end: mid.end }], {
    horizonDays: 7,
    maxPerDay: 20,
  });
  const removed = baseline.filter(slot => !withOne.some(kept => kept.start === slot.start));
  assert.equal(
    removed.length,
    3,
    `una reunión de 30 minutos con 10 de buffer inhabilita 3 franjas, no ${removed.length}`,
  );
  assert.equal(new Set(removed.map(slot => slot.dayKey)).size, 1, "todas caen en el mismo día");
});

check("el tope diario se respeta con reuniones ya agendadas", () => {
  const now = instantFromWallClock({ year: 2026, month: 10, day: 5, hour: 8, minute: 0 }, TZ);

  // Sin cuota previa, el tope recorta cada día.
  const capped = availableSlots(now, [], { horizonDays: 7, maxPerDay: 2 });
  const perDay = new Map<string, number>();
  for (const slot of capped) perDay.set(slot.dayKey, (perDay.get(slot.dayKey) ?? 0) + 1);
  for (const [day, count] of perDay) assert.ok(count <= 2, `${day} tiene ${count} franjas`);

  // Con dos reuniones ya tomadas el lunes 5, ese día desaparece entero.
  const bookedPerDay = new Map([["2026-10-05", 2]]);
  const withQuota = availableSlots(now, [], {
    horizonDays: 7,
    maxPerDay: 2,
    bookedPerDay,
  });
  assert.ok(
    !withQuota.some(slot => slot.dayKey === "2026-10-05"),
    "el lunes con la cuota completa no debería ofrecer franjas",
  );
  assert.ok(
    withQuota.some(slot => slot.dayKey === "2026-10-06"),
    "el resto de los días debe seguir disponible",
  );
});

check("los intervalos que se tocan se unen", () => {
  const merged = mergeIntervals([
    { start: 100, end: 200 },
    { start: 200, end: 300 },
    { start: 500, end: 600 },
    { start: 250, end: 260 },
  ]);
  assert.deepEqual(merged, [
    { start: 100, end: 300 },
    { start: 500, end: 600 },
  ]);
});

check("una zona horaria inventada no se guarda", () => {
  assert.equal(safeTimeZone("Europe/Madrid"), "Europe/Madrid");
  assert.equal(safeTimeZone("Marte/Olympus"), TZ);
  assert.equal(safeTimeZone(null), TZ);
});

console.log(`\n${checks} comprobaciones del motor de agenda, todas en verde.`);
