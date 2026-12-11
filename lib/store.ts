import { and, eq, gte, isNotNull, lt } from "drizzle-orm";
import { getDb } from "../db";
import { bookings, quotations, type Booking } from "../db/schema";
/**
 * Acceso a la base de datos.
 *
 * Cuando el binding todavía no existe, la capa de arriba tiene que poder decirlo
 * con claridad en vez de mostrar un error críptico o, peor, un éxito falso.
 */

export type StoreFailure = {
  ok: false;
  code: "sin_base_de_datos" | "tabla_ausente" | "conflicto" | "error";
  message: string;
};

export type StoreOk<T> = { ok: true; data: T };
export type StoreResult<T> = StoreOk<T> | StoreFailure;

function translate(error: unknown): StoreFailure {
  const message = error instanceof Error ? error.message : String(error);
  const detail =
    error instanceof Error && error.cause instanceof Error ? error.cause.message : "";
  const combined = `${message}\n${detail}`;

  if (/D1 binding|unavailable|env\.DB/i.test(combined)) {
    return {
      ok: false,
      code: "sin_base_de_datos",
      message:
        "La base de datos todavía no está conectada. Activa el binding `d1` en .openai/hosting.json y vuelve a intentarlo.",
    };
  }
  if (/no such table/i.test(combined)) {
    return {
      ok: false,
      code: "tabla_ausente",
      message:
        "Falta crear las tablas. Ejecuta `npm run db:generate` y aplica la migración antes de recibir solicitudes.",
    };
  }
  if (/UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(combined)) {
    return { ok: false, code: "conflicto", message: "Ese registro ya existe." };
  }
  return { ok: false, code: "error", message: `La base de datos falló: ${message}` };
}

export async function withStore<T>(run: () => Promise<T>): Promise<StoreResult<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    return translate(error);
  }
}

export function db() {
  return getDb();
}

export async function insertBooking(row: typeof bookings.$inferInsert): Promise<StoreResult<Booking>> {
  return withStore(async () => {
    const [created] = await db().insert(bookings).values(row).returning();
    return created;
  });
}

export async function attachMeeting(
  id: string,
  values: { meetUrl: string; calendarEventId: string; status?: string },
): Promise<StoreResult<Booking | undefined>> {
  return withStore(async () => {
    const [updated] = await db()
      .update(bookings)
      .set({
        meetUrl: values.meetUrl,
        calendarEventId: values.calendarEventId,
        status: values.status ?? "confirmed",
      })
      .where(eq(bookings.id, id))
      .returning();
    return updated;
  });
}

export async function markConfirmationSent(id: string): Promise<StoreResult<true>> {
  return withStore(async () => {
    await db()
      .update(bookings)
      .set({ confirmationSentAt: new Date().toISOString() })
      .where(eq(bookings.id, id));
    return true as const;
  });
}

/** Libera la franja cuando la reunión no llegó a crearse. */
export async function releaseBooking(id: string): Promise<StoreResult<true>> {
  return withStore(async () => {
    await db().delete(bookings).where(eq(bookings.id, id));
    return true as const;
  });
}

export async function bookingsBetween(from: number, to: number): Promise<StoreResult<Booking[]>> {
  return withStore(() =>
    db()
      .select()
      .from(bookings)
      .where(and(gte(bookings.startAt, from), lt(bookings.startAt, to), eq(bookings.status, "confirmed"))),
  );
}

export async function findBookingByStart(startAt: number): Promise<StoreResult<Booking[]>> {
  return withStore(() => db().select().from(bookings).where(eq(bookings.startAt, startAt)).limit(1));
}

export async function insertQuotation(
  row: typeof quotations.$inferInsert,
): Promise<StoreResult<typeof quotations.$inferSelect>> {
  return withStore(async () => {
    const [created] = await db().insert(quotations).values(row).returning();
    return created;
  });
}

export async function findQuotationByFolio(
  folio: string,
): Promise<StoreResult<typeof quotations.$inferSelect[]>> {
  return withStore(() => db().select().from(quotations).where(eq(quotations.folio, folio)).limit(1));
}

/** Cuenta solo las cotizaciones emitidas: las rechazadas no consumen folio. */
export async function countQuotations(): Promise<StoreResult<number>> {
  return withStore(async () => {
    const rows = await db()
      .select({ id: quotations.id })
      .from(quotations)
      .where(isNotNull(quotations.folio));
    return rows.length;
  });
}

/** Cierra la cotización reservada con sus montos y el resultado del envío. */
export async function updateQuotation(
  id: string,
  values: Partial<typeof quotations.$inferInsert>,
): Promise<StoreResult<true>> {
  return withStore(async () => {
    await db().update(quotations).set(values).where(eq(quotations.id, id));
    return true as const;
  });
}

export type Store = {
  insertBooking: typeof insertBooking;
  attachMeeting: typeof attachMeeting;
  markConfirmationSent: typeof markConfirmationSent;
  releaseBooking: typeof releaseBooking;
  bookingsBetween: typeof bookingsBetween;
  findBookingByStart: typeof findBookingByStart;
  insertQuotation: typeof insertQuotation;
  updateQuotation: typeof updateQuotation;
  findQuotationByFolio: typeof findQuotationByFolio;
  countQuotations: typeof countQuotations;
};
