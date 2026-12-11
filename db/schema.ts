import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Reuniones agendadas con el estudio.
 *
 * `startAt` se guarda como epoch en milisegundos UTC: es el único valor que no
 * se rompe cuando Chile cambia de hora. La zona del visitante solo se conserva
 * para mostrar y para redactar el correo.
 */
export const bookings = sqliteTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    company: text("company").notNull().default(""),
    serviceSlug: text("service_slug").notNull().default(""),
    goal: text("goal").notNull().default(""),
    message: text("message").notNull().default(""),
    investmentStage: text("investment_stage").notNull().default(""),
    monthlyInvestmentClp: integer("monthly_investment_clp").notNull().default(0),
    investmentChannels: text("investment_channels").notNull().default(""),
    startAt: integer("start_at").notNull(),
    endAt: integer("end_at").notNull(),
    timezone: text("timezone").notNull().default("America/Santiago"),
    meetUrl: text("meet_url").notNull().default(""),
    calendarEventId: text("calendar_event_id").notNull().default(""),
    status: text("status").notNull().default("confirmed"),
    source: text("source").notNull().default("agenda"),
    diagnosticSlug: text("diagnostic_slug").notNull().default(""),
    diagnosticAnswers: text("diagnostic_answers").notNull().default(""),
    consent: integer("consent").notNull().default(0),
    userAgent: text("user_agent").notNull().default(""),
    confirmationSentAt: text("confirmation_sent_at"),
  },
  table => [
    // Una franja solo puede pertenecer a una reunión. Es la última defensa
    // contra dos visitantes reservando el mismo hueco a la vez.
    uniqueIndex("bookings_start_at_unique").on(table.startAt),
    index("bookings_created_at_idx").on(table.createdAt),
  ],
);

/**
 * Solicitudes de cotización. Se guarda incluso cuando no califica, porque el
 * motivo es información comercial: alguien pidió precios y conviene llamarlo.
 */
export const quotations = sqliteTable(
  "quotations",
  {
    id: text("id").primaryKey(),
    /**
     * Nulo mientras la solicitud no llega a ser una cotización.
     *
     * Las solicitudes que no cumplen la condición de inversión se registran sin
     * folio, y el índice único de abajo exige que ese «sin folio» sea NULL: con
     * una cadena vacía, la segunda solicitud rechazada chocaba con la primera y
     * se perdía sin que nadie se enterara.
     */
    folio: text("folio"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    bookingId: text("booking_id").notNull().default(""),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    company: text("company").notNull().default(""),
    serviceSlug: text("service_slug").notNull(),
    notes: text("notes").notNull().default(""),
    investmentStage: text("investment_stage").notNull().default(""),
    monthlyInvestmentClp: integer("monthly_investment_clp").notNull().default(0),
    investmentChannels: text("investment_channels").notNull().default(""),
    qualifies: integer("qualifies").notNull().default(0),
    reason: text("reason").notNull().default(""),
    lines: text("lines").notNull().default("[]"),
    netClp: integer("net_clp").notNull().default(0),
    taxClp: integer("tax_clp").notNull().default(0),
    totalClp: integer("total_clp").notNull().default(0),
    status: text("status").notNull().default("blocked"),
    providerId: text("provider_id").notNull().default(""),
    deliveryError: text("delivery_error").notNull().default(""),
    sentAt: text("sent_at"),
  },
  table => [
    uniqueIndex("quotations_folio_unique").on(table.folio),
    index("quotations_created_at_idx").on(table.createdAt),
  ],
);

export type Booking = typeof bookings.$inferSelect;
export type Quotation = typeof quotations.$inferSelect;
