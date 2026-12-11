import { bookMeeting } from "@/lib/agenda/service";
import { serverEnv } from "@/lib/env";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { bookingSchema, firstIssue } from "@/lib/validation";

/** POST /api/agenda — agenda una reunión por Google Meet. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, code: "datos", message: "No pudimos leer la solicitud.", retryable: false },
      { status: 400 },
    );
  }

  const parsed = bookingSchema.safeParse(body);
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return Response.json(
      { ok: false, code: "datos", field: issue.field, message: issue.message, retryable: false },
      { status: 400 },
    );
  }

  const payload = parsed.data;

  // El campo trampa solo lo rellenan los robots; una persona nunca lo ve.
  if (payload.website.length > 0) {
    return Response.json(
      { ok: false, code: "datos", message: "No pudimos procesar la solicitud.", retryable: false },
      { status: 400 },
    );
  }

  // El límite se aplica después de validar: quien se equivoca al escribir y
  // corrige no debería quedarse sin intentos.
  const limited = rateLimit(`agenda:${clientKey(request)}`, serverEnv.bookingRateLimit, 15 * 60 * 1000);
  if (!limited.allowed) {
    return Response.json(
      {
        ok: false,
        code: "demasiadas_solicitudes",
        message: "Ya recibimos varias solicitudes tuyas. Escríbenos por correo si necesitas otra cosa.",
        retryable: false,
      },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  const result = await bookMeeting(
    {
      name: payload.name,
      email: payload.email.toLowerCase(),
      phone: payload.phone,
      company: payload.company,
      serviceSlug: payload.serviceSlug,
      message: payload.message,
      investmentStage: payload.investmentStage,
      monthlyInvestmentClp: payload.monthlyInvestmentClp,
      investmentChannels: payload.investmentChannels.join(","),
      startAt: payload.startAt,
      timezone: payload.timezone,
      consent: payload.consent,
      source: payload.source,
      diagnosticSlug: payload.diagnosticSlug,
      diagnosticAnswers: JSON.stringify(payload.diagnosticAnswers).slice(0, 2000),
    },
    {
      origin: new URL(request.url).origin,
      userAgent: request.headers.get("user-agent") ?? "",
    },
  );

  if (!result.ok) {
    const status =
      result.code === "agenda_no_configurada"
        ? 503
        : result.code === "franja_ocupada" || result.code === "franja_no_ofrecida"
          ? 409
          : 502;
    return Response.json(result, { status });
  }

  return Response.json(result, { status: 201, headers: { "cache-control": "no-store" } });
}
