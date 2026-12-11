import { requestQuotation } from "@/lib/cotizacion/service";
import { serverEnv } from "@/lib/env";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { firstIssue, quotationSchema } from "@/lib/validation";

/**
 * POST /api/cotizacion
 *
 * Emite y envía una cotización solo si la persona ya está invirtiendo dinero.
 * Cuando no cumple la condición responde 200 con `qualified: false` y el motivo:
 * no es un error del visitante, es una decisión del estudio y merece explicarse.
 */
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

  const parsed = quotationSchema.safeParse(body);
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return Response.json(
      { ok: false, code: "datos", field: issue.field, message: issue.message, retryable: false },
      { status: 400 },
    );
  }

  const payload = parsed.data;
  if (payload.website.length > 0) {
    return Response.json(
      { ok: false, code: "datos", message: "No pudimos procesar la solicitud.", retryable: false },
      { status: 400 },
    );
  }

  // Después de validar: corregir un dato no consume el cupo de cotizaciones.
  const limited = rateLimit(`cotiza:${clientKey(request)}`, serverEnv.quotationRateLimit, 60 * 60 * 1000);
  if (!limited.allowed) {
    return Response.json(
      {
        ok: false,
        code: "demasiadas_solicitudes",
        message: "Ya recibimos tu solicitud de cotización. Te escribimos pronto.",
        retryable: false,
      },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  const result = await requestQuotation(
    {
      name: payload.name,
      email: payload.email.toLowerCase(),
      phone: payload.phone,
      company: payload.company,
      serviceSlug: payload.serviceSlug,
      notes: payload.notes,
      investmentStage: payload.investmentStage,
      monthlyInvestmentClp: payload.monthlyInvestmentClp,
      investmentChannels: payload.investmentChannels.join(","),
      consent: payload.consent,
      bookingId: payload.bookingId,
    },
    { origin: new URL(request.url).origin },
  );

  if (!result.ok) {
    return Response.json(result, { status: 502 });
  }

  return Response.json(result, { status: result.qualified ? 201 : 200 });
}
