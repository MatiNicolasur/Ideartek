import { getAvailability } from "@/lib/agenda/service";
import { serverEnv } from "@/lib/env";
import { clientKey, rateLimit } from "@/lib/rate-limit";

/** GET /api/agenda/disponibilidad?dias=10 */
export async function GET(request: Request) {
  const limited = rateLimit(
    `disp:${clientKey(request)}`,
    serverEnv.availabilityRateLimit,
    5 * 60 * 1000,
  );
  if (!limited.allowed) {
    return Response.json(
      { ok: false, code: "demasiadas_solicitudes", message: "Demasiadas consultas seguidas. Espera un momento." },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  const url = new URL(request.url);
  const requested = Number(url.searchParams.get("dias") ?? "10");
  const days = Number.isFinite(requested) ? Math.min(Math.max(Math.trunc(requested), 1), 21) : 10;
  const timezone = url.searchParams.get("zona") ?? undefined;

  const result = await getAvailability(Date.now(), { days, timezone });
  if (!result.ok) {
    return Response.json(result, { status: result.code === "agenda_no_configurada" ? 503 : 502 });
  }

  return Response.json(
    { ok: true, ...result.data },
    // La disponibilidad cambia con cada reserva: nunca se sirve de caché.
    { headers: { "cache-control": "no-store" } },
  );
}
