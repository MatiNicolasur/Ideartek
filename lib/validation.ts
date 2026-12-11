import { z } from "zod";

/**
 * Esquemas compartidos entre las rutas y el navegador.
 *
 * El servidor no confía en nada de lo que llega: la franja horaria se revalida
 * contra la agenda real y los montos declarados se acotan aquí.
 */

export const investmentStageSchema = z.enum(["activo", "ocasional", "ninguna", ""]);

export const bookingSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre.").max(120),
  email: z.string().trim().email("Revisa el correo: no parece válido.").max(200),
  phone: z.string().trim().max(40).optional().default(""),
  company: z.string().trim().max(160).optional().default(""),
  serviceSlug: z.string().trim().max(60).optional().default(""),
  message: z.string().trim().max(2000).optional().default(""),
  investmentStage: investmentStageSchema.optional().default(""),
  monthlyInvestmentClp: z.number().int().min(0).max(1_000_000_000).optional().default(0),
  investmentChannels: z.array(z.string().trim().max(40)).max(8).optional().default([]),
  startAt: z.number().int().positive("Elige un horario."),
  timezone: z.string().trim().max(64).optional().default("America/Santiago"),
  consent: z.literal(true, {
    errorMap: () => ({ message: "Necesitamos tu autorización para agendar y escribirte." }),
  }),
  source: z.enum(["landing", "agenda", "diagnostico"]).optional().default("agenda"),
  diagnosticSlug: z.string().trim().max(60).optional().default(""),
  diagnosticAnswers: z.record(z.string(), z.string().max(200)).optional().default({}),
  /** Campo trampa: un humano no lo ve ni lo rellena. */
  website: z.string().max(0).optional().default(""),
});

export type BookingPayload = z.infer<typeof bookingSchema>;

export const quotationSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre.").max(120),
  email: z.string().trim().email("Revisa el correo: no parece válido.").max(200),
  phone: z.string().trim().max(40).optional().default(""),
  company: z.string().trim().max(160).optional().default(""),
  serviceSlug: z.string().trim().min(1, "Elige el servicio que quieres cotizar.").max(60),
  notes: z
    .string()
    .trim()
    .min(40, "Cuéntanos un poco más: sin contexto, cualquier monto sería inventado.")
    .max(2000),
  investmentStage: z.enum(["activo", "ocasional", "ninguna"], {
    errorMap: () => ({ message: "Indica tu situación de inversión." }),
  }),
  monthlyInvestmentClp: z.number().int().min(0).max(1_000_000_000).optional().default(0),
  investmentChannels: z.array(z.string().trim().max(40)).max(8).optional().default([]),
  consent: z.literal(true, {
    errorMap: () => ({ message: "Necesitamos tu autorización para enviarte la cotización." }),
  }),
  bookingId: z.string().trim().max(60).optional().default(""),
  website: z.string().max(0).optional().default(""),
});

export type QuotationPayload = z.infer<typeof quotationSchema>;

/** Primer mensaje de error, listo para mostrar en el formulario. */
export function firstIssue(error: z.ZodError): { field: string; message: string } {
  const issue = error.issues[0];
  return {
    field: String(issue?.path?.[0] ?? ""),
    message: issue?.message ?? "Revisa los datos enviados.",
  };
}
