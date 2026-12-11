import { env as workerEnv } from "cloudflare:workers";

/**
 * Un solo lugar donde se leen los secretos.
 *
 * En producción llegan como bindings del Worker. En desarrollo local se cargan
 * desde `.dev.vars` (convención de Wrangler) o desde el entorno del proceso.
 * Nunca se imprimen ni se devuelven al navegador: `describeIntegrations()`
 * solo publica booleanos.
 */
function read(key: string): string {
  const fromBinding = (workerEnv as unknown as Record<string, unknown> | undefined)?.[key];
  if (typeof fromBinding === "string" && fromBinding.length > 0) return fromBinding;
  const fromProcess = typeof process !== "undefined" ? process.env?.[key] : undefined;
  return typeof fromProcess === "string" ? fromProcess : "";
}

export const serverEnv = {
  get googleClientId() {
    return read("GOOGLE_CLIENT_ID");
  },
  get googleClientSecret() {
    return read("GOOGLE_CLIENT_SECRET");
  },
  get googleRefreshToken() {
    return read("GOOGLE_REFRESH_TOKEN");
  },
  get googleCalendarId() {
    return read("GOOGLE_CALENDAR_ID") || "primary";
  },
  get resendApiKey() {
    return read("RESEND_API_KEY");
  },
  /** Remitente verificado en Resend, por ejemplo "Ideartek <hola@ideartek.cl>". */
  get mailFrom() {
    return read("MAIL_FROM");
  },
  /** Copia interna de cada reunión y cada cotización. */
  get notifyTo() {
    return read("BOOKING_NOTIFY_TO");
  },
  /** Clave para ver una cotización emitida por enlace directo. */
  get folioSecret() {
    return read("FOLIO_SECRET");
  },
  /**
   * Modo de verificación: los adaptadores de Google y Resend devuelven
   * respuestas deterministas y el correo no sale. La interfaz lo muestra de
   * forma visible. Solo se activa con esta variable puesta a "true".
   */
  get mockIntegrations() {
    return read("MOCK_INTEGRATIONS") === "true";
  },
  /**
   * Cuotas antifraude. Se pueden subir en desarrollo para repetir las
   * comprobaciones; en producción conviene dejarlas como están.
   */
  get bookingRateLimit() {
    return positiveInteger(read("RATE_LIMIT_RESERVAS"), 6);
  },
  get quotationRateLimit() {
    return positiveInteger(read("RATE_LIMIT_COTIZACIONES"), 4);
  },
  get availabilityRateLimit() {
    return positiveInteger(read("RATE_LIMIT_DISPONIBILIDAD"), 60);
  },
};

function positiveInteger(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export type IntegrationState = { ready: boolean; missing: string[] };

function state(required: string[], values: string[]): IntegrationState {
  const missing = required.filter((_, i) => values[i].length === 0);
  return { ready: missing.length === 0, missing };
}

export function integrationStatus() {
  const calendar = state(
    ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"],
    [serverEnv.googleClientId, serverEnv.googleClientSecret, serverEnv.googleRefreshToken],
  );
  const mail = state(
    ["RESEND_API_KEY", "MAIL_FROM"],
    [serverEnv.resendApiKey, serverEnv.mailFrom],
  );
  const mock = serverEnv.mockIntegrations;
  return {
    mode: mock ? ("verificacion" as const) : ("produccion" as const),
    calendar: mock ? { ready: true, missing: [] } : calendar,
    mail: mock ? { ready: true, missing: [] } : mail,
  };
}
