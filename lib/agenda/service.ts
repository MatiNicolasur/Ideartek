import { integrationStatus, serverEnv } from "../env";
import { bookingConfirmationEmail, bookingNoticeEmail } from "../mail/templates";
import { sendMail } from "../mail/resend";
import { services, type ServiceSlug } from "../services";
import {
  attachMeeting,
  bookingsBetween,
  insertBooking,
  markConfirmationSent,
  releaseBooking,
} from "../store";
import { busyIntervals, calendarIsConfigured, createMeeting, deleteMeeting } from "./google";
import { agendaConfig, availableSlots, dayKeyOf, isOfferedSlot, type BusyInterval, type Slot } from "./slots";
import { describeInstant, safeTimeZone, STUDIO_TIMEZONE } from "./time";

const dayLabelFormatter = new Intl.DateTimeFormat("es-CL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: STUDIO_TIMEZONE,
});

export type AvailabilityDay = {
  dayKey: string;
  label: string;
  slots: { start: number; iso: string; time: string; label: string }[];
};

export type AvailabilityPayload = {
  timezone: string;
  label: string;
  durationMinutes: number;
  bufferMinutes: number;
  days: AvailabilityDay[];
  mode: "produccion" | "verificacion";
  integrations: { calendar: boolean; mail: boolean };
};

export type AvailabilityFailure = {
  ok: false;
  code: "agenda_no_configurada" | "calendario" | "base_de_datos";
  message: string;
};

export type AvailabilityOk = { ok: true; data: AvailabilityPayload };

export async function getAvailability(
  now: number,
  options: { days?: number; timezone?: string } = {},
): Promise<AvailabilityOk | AvailabilityFailure> {
  const status = integrationStatus();
  if (!calendarIsConfigured()) {
    return {
      ok: false,
      code: "agenda_no_configurada",
      message:
        "La agenda en línea todavía no está conectada al calendario del estudio. Escríbenos y coordinamos por correo.",
    };
  }

  const horizonEnd = now + (agendaConfig.horizonDays + 1) * 24 * 60 * 60 * 1000;
  const busy = await collectBusy(now, horizonEnd);
  if (!busy.ok) return { ok: false, code: "calendario", message: busy.message };

  const slots = availableSlots(now, busy.data.intervals, {
    limitDays: options.days ?? 10,
    bookedPerDay: busy.data.bookedPerDay,
  });

  const timezone = safeTimeZone(options.timezone);
  const grouped = new Map<string, Slot[]>();
  for (const slot of slots) {
    const list = grouped.get(slot.dayKey);
    if (list) list.push(slot);
    else grouped.set(slot.dayKey, [slot]);
  }

  const days: AvailabilityDay[] = [...grouped.entries()].map(([dayKey, daySlots]) => ({
    dayKey,
    label: capitalize(dayLabelFormatter.format(new Date(daySlots[0].start))),
    slots: daySlots.map(slot => ({
      start: slot.start,
      iso: new Date(slot.start).toISOString(),
      time: slot.time,
      label: describeInstant(slot.start, timezone),
    })),
  }));

  return {
    ok: true,
    data: {
      timezone,
      label: agendaConfig.label,
      durationMinutes: agendaConfig.durationMinutes,
      bufferMinutes: agendaConfig.bufferMinutes,
      days,
      mode: status.mode,
      integrations: {
        calendar: status.calendar.ready,
        mail: status.mail.ready,
      },
    },
  };
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

type BusyCollection = {
  intervals: BusyInterval[];
  bookedPerDay: Map<string, number>;
};

/**
 * Lo que ocupa la agenda: el calendario del estudio más las reuniones que ya
 * confirmamos nosotros. La cuota diaria se cuenta solo con las nuestras.
 */
async function collectBusy(
  from: number,
  to: number,
): Promise<{ ok: true; data: BusyCollection } | { ok: false; message: string }> {
  const remote = await busyIntervals(from, to);
  if (!remote.ok) return { ok: false, message: remote.message };

  const own = await bookingsBetween(from, to);
  if (!own.ok) return { ok: false, message: own.message };

  const intervals: BusyInterval[] = [
    ...remote.data,
    ...own.data.map(row => ({ start: row.startAt, end: row.endAt })),
  ];

  const bookedPerDay = new Map<string, number>();
  for (const row of own.data) {
    const day = dayKeyOf(row.startAt);
    bookedPerDay.set(day, (bookedPerDay.get(day) ?? 0) + 1);
  }

  return { ok: true, data: { intervals, bookedPerDay } };
}

export type BookingInput = {
  name: string;
  email: string;
  phone: string;
  company: string;
  serviceSlug: string;
  message: string;
  investmentStage: string;
  monthlyInvestmentClp: number;
  investmentChannels: string;
  startAt: number;
  timezone: string;
  consent: boolean;
  source: string;
  diagnosticSlug: string;
  diagnosticAnswers: string;
};

export type BookingSuccess = {
  ok: true;
  bookingId: string;
  start: number;
  end: number;
  timezone: string;
  whenLabel: string;
  meetUrl: string;
  emailDelivered: boolean;
  emailError: string;
  studioNotified: boolean;
  mode: "produccion" | "verificacion";
};

export type BookingFailure = {
  ok: false;
  code:
    | "franja_no_ofrecida"
    | "franja_ocupada"
    | "calendario"
    | "base_de_datos"
    | "agenda_no_configurada";
  message: string;
  retryable: boolean;
};

/**
 * Reserva una reunión.
 *
 * El orden importa: primero se reclama la franja en la base de datos —el índice
 * único sobre `start_at` impide que dos personas tomen la misma hora— y recién
 * después se crea el evento. Si el evento falla, se libera la franja; si el
 * correo falla, la reunión sigue en pie y se dice con franqueza.
 */
export async function bookMeeting(
  input: BookingInput,
  context: { origin: string; userAgent: string; now?: number },
): Promise<BookingSuccess | BookingFailure> {
  const now = context.now ?? Date.now();

  if (!calendarIsConfigured()) {
    return {
      ok: false,
      code: "agenda_no_configurada",
      message:
        "La agenda en línea todavía no está conectada. Escríbenos por correo y coordinamos la reunión a mano.",
      retryable: false,
    };
  }

  if (!isOfferedSlot(input.startAt, now)) {
    return {
      ok: false,
      code: "franja_no_ofrecida",
      message: "Ese horario no forma parte de la agenda disponible. Elige otra franja.",
      retryable: false,
    };
  }

  const horizonEnd = input.startAt + agendaConfig.durationMinutes * 60 * 1000 + 60 * 60 * 1000;
  const busy = await collectBusy(now - 60 * 60 * 1000, horizonEnd);
  if (!busy.ok) {
    return { ok: false, code: "calendario", message: busy.message, retryable: true };
  }
  const buffer = agendaConfig.bufferMinutes * 60 * 1000;
  const start = input.startAt;
  const end = start + agendaConfig.durationMinutes * 60 * 1000;
  const collides = busy.data.intervals.some(
    interval => start - buffer < interval.end && end + buffer > interval.start,
  );
  if (collides) {
    return {
      ok: false,
      code: "franja_ocupada",
      message: "Esa franja se ocupó hace un momento. Elige otra hora, por favor.",
      retryable: false,
    };
  }

  const bookingId = newBookingId(now);
  const timezone = safeTimeZone(input.timezone);
  const claimed = await insertBooking({
    id: bookingId,
    name: input.name,
    email: input.email,
    phone: input.phone,
    company: input.company,
    serviceSlug: input.serviceSlug,
    goal: input.serviceSlug,
    message: input.message,
    investmentStage: input.investmentStage,
    monthlyInvestmentClp: input.monthlyInvestmentClp,
    investmentChannels: input.investmentChannels,
    startAt: start,
    endAt: end,
    timezone,
    status: "pending",
    source: input.source,
    diagnosticSlug: input.diagnosticSlug,
    diagnosticAnswers: input.diagnosticAnswers,
    consent: input.consent ? 1 : 0,
    userAgent: context.userAgent.slice(0, 300),
  });

  if (!claimed.ok) {
    if (claimed.code === "conflicto") {
      return {
        ok: false,
        code: "franja_ocupada",
        message: "Esa franja acaba de ocuparse. Elige otra hora, por favor.",
        retryable: false,
      };
    }
    return {
      ok: false,
      code: "base_de_datos",
      message: claimed.message,
      retryable: claimed.code === "error",
    };
  }

  const serviceName = input.serviceSlug in services ? services[input.serviceSlug as ServiceSlug].name : "Ideartek";
  const event = await createMeeting({
    requestId: bookingId,
    summary: `Ideartek · ${serviceName}${input.company ? ` · ${input.company}` : ""}`,
    description: [
      `Reunión con ${input.name}${input.company ? ` (${input.company})` : ""}.`,
      `Correo: ${input.email}`,
      input.phone ? `Teléfono: ${input.phone}` : "",
      input.message ? `\nContexto:\n${input.message}` : "",
      `\nReferencia interna: ${bookingId}`,
    ]
      .filter(Boolean)
      .join("\n"),
    start,
    end,
    attendeeEmail: input.email,
    attendeeName: input.name,
    timezone: STUDIO_TIMEZONE,
  });

  if (!event.ok) {
    // Sin evento no hay reunión: se libera la franja para que no quede tomada.
    await releaseBooking(bookingId);
    return {
      ok: false,
      code: "calendario",
      message: event.message,
      retryable: event.retryable,
    };
  }

  const saved = await attachMeeting(bookingId, {
    meetUrl: event.data.meetUrl,
    calendarEventId: event.data.eventId,
  });
  if (!saved.ok) {
    // El evento existe pero no pudimos guardar su enlace: se deshace el evento
    // para no dejar una reunión que nadie puede confirmar.
    await deleteMeeting(event.data.eventId);
    await releaseBooking(bookingId);
    return { ok: false, code: "base_de_datos", message: saved.message, retryable: true };
  }

  const whenLabel = describeInstant(start, timezone);
  const emailInput = {
    origin: context.origin,
    name: input.name,
    email: input.email,
    company: input.company,
    serviceSlug: input.serviceSlug,
    start,
    end,
    timezone,
    meetUrl: event.data.meetUrl,
    bookingId,
    investmentStage: input.investmentStage,
    monthlyInvestmentClp: input.monthlyInvestmentClp,
    message: input.message,
    diagnosticSlug: input.diagnosticSlug,
  };

  const confirmation = bookingConfirmationEmail(emailInput);
  const delivered = await sendMail({
    to: input.email,
    subject: confirmation.subject,
    html: confirmation.html,
    text: confirmation.text,
    replyTo: serverEnv.notifyTo || undefined,
  });

  if (delivered.ok) {
    await markConfirmationSent(bookingId);
  } else {
    console.error("No se pudo enviar la confirmación de la reunión", delivered.code, delivered.message);
  }

  let studioNotified = false;
  if (serverEnv.notifyTo) {
    const notice = bookingNoticeEmail(emailInput);
    const sent = await sendMail({
      to: serverEnv.notifyTo,
      subject: notice.subject,
      html: notice.html,
      text: notice.text,
      replyTo: input.email,
    });
    studioNotified = sent.ok;
    if (!sent.ok) console.error("No se pudo avisar al estudio", sent.code, sent.message);
  }

  return {
    ok: true,
    bookingId,
    start,
    end,
    timezone,
    whenLabel,
    meetUrl: event.data.meetUrl,
    emailDelivered: delivered.ok,
    emailError: delivered.ok ? "" : delivered.message,
    studioNotified,
    mode: integrationStatus().mode,
  };
}

/** Referencia corta y legible: R-6K2M4A. */
function newBookingId(now: number): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
  return `R-${suffix}-${String(now % 1000).padStart(3, "0")}`;
}
