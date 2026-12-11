import { serverEnv } from "../env";
import { STUDIO_TIMEZONE } from "./time";

/**
 * Google Calendar con el token de actualización de la cuenta del estudio.
 *
 * Se eligió OAuth con refresh token en vez de una cuenta de servicio: la
 * cuenta de servicio solo puede reservar en un calendario de Workspace con
 * delegación de dominio, y el estudio necesita que la reunión aparezca en su
 * calendario real y que el enlace de Meet sea suyo.
 */

export type CalendarFailure = {
  ok: false;
  code:
    | "no_configurado"
    | "credenciales_rechazadas"
    | "sin_permiso"
    | "cuota"
    | "red"
    | "respuesta_invalida";
  message: string;
  /** Si conviene reintentar tal cual. */
  retryable: boolean;
};

export type CalendarOk<T> = { ok: true; data: T };

export type CalendarResult<T> = CalendarOk<T> | CalendarFailure;

export type BusyInterval = { start: number; end: number };

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/calendar/v3";

let tokenCache: { value: string; expiresAt: number } | null = null;

function configured(): boolean {
  return Boolean(
    serverEnv.googleClientId && serverEnv.googleClientSecret && serverEnv.googleRefreshToken,
  );
}

function failure(
  code: CalendarFailure["code"],
  message: string,
  retryable = false,
): CalendarFailure {
  return { ok: false, code, message, retryable };
}

/** Traduce un error HTTP de Google a algo que la interfaz pueda explicar. */
function translate(status: number, body: string): CalendarFailure {
  if (status === 400 && /invalid_grant/i.test(body)) {
    return failure(
      "credenciales_rechazadas",
      "El permiso de Google fue revocado o venció. Hay que generar un token de actualización nuevo.",
    );
  }
  if (status === 401) {
    return failure("credenciales_rechazadas", "Google rechazó las credenciales del calendario.");
  }
  if (status === 403 && /quota|rateLimitExceeded/i.test(body)) {
    return failure("cuota", "Google limitó las consultas al calendario. Intenta en unos minutos.", true);
  }
  if (status === 403) {
    return failure("sin_permiso", "La cuenta de Google no tiene permiso sobre ese calendario.");
  }
  if (status === 404) {
    return failure("sin_permiso", "El calendario configurado no existe o no está compartido con esa cuenta.");
  }
  return failure("respuesta_invalida", `Google respondió ${status}.`, status >= 500);
}

async function accessToken(): Promise<CalendarResult<string>> {
  if (serverEnv.mockIntegrations) return { ok: true, data: "token-de-verificacion" };
  if (!configured()) {
    return failure(
      "no_configurado",
      "Falta configurar el acceso a Google Calendar (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).",
    );
  }
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) {
    return { ok: true, data: tokenCache.value };
  }

  let response: Response;
  try {
    response = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: serverEnv.googleClientId,
        client_secret: serverEnv.googleClientSecret,
        refresh_token: serverEnv.googleRefreshToken,
        grant_type: "refresh_token",
      }),
    });
  } catch (error) {
    return failure("red", `No se pudo contactar a Google: ${(error as Error).message}`, true);
  }

  const text = await response.text();
  if (!response.ok) return translate(response.status, text);

  try {
    const payload = JSON.parse(text) as { access_token?: string; expires_in?: number };
    if (!payload.access_token) {
      return failure("respuesta_invalida", "Google no devolvió un token de acceso.");
    }
    tokenCache = {
      value: payload.access_token,
      expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000,
    };
    return { ok: true, data: payload.access_token };
  } catch {
    return failure("respuesta_invalida", "La respuesta de Google no se pudo interpretar.");
  }
}

/** Franjas ocupadas del calendario del estudio entre dos instantes. */
export async function busyIntervals(
  timeMin: number,
  timeMax: number,
): Promise<CalendarResult<BusyInterval[]>> {
  if (serverEnv.mockIntegrations) return { ok: true, data: [] };

  const token = await accessToken();
  if (!token.ok) return token;

  let response: Response;
  try {
    response = await fetch(`${API}/freeBusy`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token.data}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        timeMin: new Date(timeMin).toISOString(),
        timeMax: new Date(timeMax).toISOString(),
        timeZone: STUDIO_TIMEZONE,
        items: [{ id: serverEnv.googleCalendarId }],
      }),
    });
  } catch (error) {
    return failure("red", `No se pudo consultar el calendario: ${(error as Error).message}`, true);
  }

  const text = await response.text();
  if (!response.ok) return translate(response.status, text);

  try {
    const payload = JSON.parse(text) as {
      calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }>;
    };
    const calendar = payload.calendars?.[serverEnv.googleCalendarId];
    if (!calendar) {
      return failure("sin_permiso", "El calendario configurado no aparece en la respuesta de Google.");
    }
    if (calendar.errors?.length) {
      return failure("sin_permiso", "Google reportó un problema al leer el calendario.");
    }
    const busy = (calendar.busy ?? [])
      .map(interval => ({ start: Date.parse(interval.start), end: Date.parse(interval.end) }))
      .filter(interval => Number.isFinite(interval.start) && Number.isFinite(interval.end));
    return { ok: true, data: busy };
  } catch {
    return failure("respuesta_invalida", "La disponibilidad de Google no se pudo interpretar.");
  }
}

export type CreatedEvent = { eventId: string; meetUrl: string; htmlLink: string };

export type EventInput = {
  /** Identificador estable: repetir la llamada no duplica la reunión. */
  requestId: string;
  summary: string;
  description: string;
  start: number;
  end: number;
  attendeeEmail: string;
  attendeeName: string;
  timezone?: string;
};

/**
 * Crea la reunión con enlace de Meet.
 *
 * `conferenceDataVersion=1` es obligatorio: sin ese parámetro Google acepta el
 * evento y descarta la solicitud de conferencia en silencio.
 */
export async function createMeeting(input: EventInput): Promise<CalendarResult<CreatedEvent>> {
  if (serverEnv.mockIntegrations) {
    return {
      ok: true,
      data: {
        eventId: `verificacion-${input.requestId}`,
        meetUrl: `https://meet.google.com/verificacion-${input.requestId.slice(0, 8)}`,
        htmlLink: "https://calendar.google.com/",
      },
    };
  }

  const token = await accessToken();
  if (!token.ok) return token;

  const timezone = input.timezone ?? STUDIO_TIMEZONE;
  const calendarId = encodeURIComponent(serverEnv.googleCalendarId);

  let response: Response;
  try {
    response = await fetch(
      `${API}/calendars/${calendarId}/events?conferenceDataVersion=1&sendUpdates=all`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token.data}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          summary: input.summary,
          description: input.description,
          start: { dateTime: new Date(input.start).toISOString(), timeZone: timezone },
          end: { dateTime: new Date(input.end).toISOString(), timeZone: timezone },
          attendees: [{ email: input.attendeeEmail, displayName: input.attendeeName }],
          conferenceData: {
            createRequest: {
              requestId: input.requestId,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
          reminders: {
            useDefault: false,
            overrides: [
              { method: "email", minutes: 60 },
              { method: "popup", minutes: 10 },
            ],
          },
        }),
      },
    );
  } catch (error) {
    return failure("red", `No se pudo crear la reunión: ${(error as Error).message}`, true);
  }

  const text = await response.text();
  if (!response.ok) {
    if (response.status === 409) {
      return failure(
        "respuesta_invalida",
        "Esa franja acaba de ocuparse en el calendario. Elige otra hora.",
      );
    }
    return translate(response.status, text);
  }

  try {
    const payload = JSON.parse(text) as {
      id?: string;
      hangoutLink?: string;
      htmlLink?: string;
      conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
    };
    const meetUrl =
      payload.hangoutLink ??
      payload.conferenceData?.entryPoints?.find(point => point.entryPointType === "video")?.uri ??
      "";
    if (!payload.id) return failure("respuesta_invalida", "Google no devolvió el identificador de la reunión.");
    if (!meetUrl) {
      // El evento existe pero sin videollamada: es mejor saberlo que enviar un
      // correo con un enlace vacío.
      return {
        ok: true,
        data: { eventId: payload.id, meetUrl: "", htmlLink: payload.htmlLink ?? "" },
      };
    }
    return {
      ok: true,
      data: { eventId: payload.id, meetUrl, htmlLink: payload.htmlLink ?? "" },
    };
  } catch {
    return failure("respuesta_invalida", "La respuesta de Google no se pudo interpretar.");
  }
}

/** Libera una franja cuando algo falló después de crear el evento. */
export async function deleteMeeting(eventId: string): Promise<CalendarResult<true>> {
  if (serverEnv.mockIntegrations) return { ok: true, data: true };

  const token = await accessToken();
  if (!token.ok) return token;

  const calendarId = encodeURIComponent(serverEnv.googleCalendarId);
  try {
    const response = await fetch(
      `${API}/calendars/${calendarId}/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
      { method: "DELETE", headers: { authorization: `Bearer ${token.data}` } },
    );
    if (!response.ok && response.status !== 404 && response.status !== 410) {
      return translate(response.status, await response.text());
    }
    return { ok: true, data: true };
  } catch (error) {
    return failure("red", `No se pudo liberar la franja: ${(error as Error).message}`, true);
  }
}

export function calendarIsConfigured(): boolean {
  return serverEnv.mockIntegrations || configured();
}

/** Solo para las comprobaciones: el caché del módulo no debe filtrarse entre casos. */
export function resetTokenCache() {
  tokenCache = null;
}
