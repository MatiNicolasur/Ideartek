import type { ServiceSlug } from "../services";
import { services } from "../services";

/**
 * Quién puede recibir una cotización automática.
 *
 * La regla del estudio es explícita: solo se envía una cotización con montos a
 * quien ya está invirtiendo dinero en su presencia digital. A quien todavía no
 * invierte se le ofrece la reunión, que es la puerta de entrada real.
 */

/** Inversión mensual mínima declarada, en CLP, para habilitar la cotización. */
export const MINIMUM_MONTHLY_INVESTMENT_CLP = 150_000;

export type InvestmentStage = "activo" | "ocasional" | "ninguna";

export const investmentStages: { value: InvestmentStage; label: string; hint: string }[] = [
  {
    value: "activo",
    label: "Sí, invierto todos los meses",
    hint: "Publicidad, plataforma, equipo o agencia. Hay un presupuesto en curso.",
  },
  {
    value: "ocasional",
    label: "Invierto de vez en cuando",
    hint: "Campañas puntuales o gastos sueltos, sin un presupuesto estable.",
  },
  {
    value: "ninguna",
    label: "Todavía no invierto",
    hint: "Estoy evaluando cómo partir con mi presencia digital.",
  },
];

export const investmentChannels = [
  { value: "publicidad", label: "Publicidad pagada" },
  { value: "plataforma", label: "Plataforma o tienda online" },
  { value: "agencia", label: "Agencia o proveedor" },
  { value: "equipo", label: "Equipo interno" },
  { value: "herramientas", label: "Herramientas y licencias" },
] as const;

export type QualificationInput = {
  investmentStage: string;
  monthlyInvestmentClp: number;
  serviceSlug: string;
  notes: string;
  consent: boolean;
};

export type Qualification =
  | { qualified: true; serviceSlug: ServiceSlug }
  | {
      qualified: false;
      code:
        | "sin_consentimiento"
        | "sin_servicio"
        | "sin_contexto"
        | "no_invierte"
        | "inversion_ocasional"
        | "bajo_umbral";
      reason: string;
      /** Qué se le ofrece en vez de la cotización. Siempre es la reunión. */
      nextStep: string;
    };

const MINIMUM_NOTES = 40;

export function qualifiesForQuotation(input: QualificationInput): Qualification {
  if (!input.consent) {
    return {
      qualified: false,
      code: "sin_consentimiento",
      reason: "Falta la autorización para tratar los datos y enviar la cotización por correo.",
      nextStep: "Marca la autorización y vuelve a intentarlo.",
    };
  }

  if (!(input.serviceSlug in services)) {
    return {
      qualified: false,
      code: "sin_servicio",
      reason: "No se indicó qué servicio se quiere cotizar.",
      nextStep: "Elige un servicio o agenda una reunión para definirlo juntos.",
    };
  }

  if (input.notes.trim().length < MINIMUM_NOTES) {
    return {
      qualified: false,
      code: "sin_contexto",
      reason:
        "Una cotización con montos necesita contexto: sin saber el alcance, cualquier cifra sería inventada.",
      nextStep: "Cuéntanos un poco más, o agenda una reunión y lo vemos en vivo.",
    };
  }

  if (input.investmentStage === "ninguna" || input.investmentStage === "") {
    return {
      qualified: false,
      code: "no_invierte",
      reason:
        "Por ahora no hay una inversión en curso, así que todavía no corresponde enviar montos cerrados.",
      nextStep:
        "Agenda una reunión: ahí definimos qué necesita tu web y qué tiene sentido invertir primero.",
    };
  }

  if (input.investmentStage === "ocasional") {
    return {
      qualified: false,
      code: "inversion_ocasional",
      reason:
        "La inversión actual es ocasional. Antes de comprometer un presupuesto conviene ordenar el recorrido.",
      nextStep:
        "Agenda una reunión: revisamos tu punto de partida y, si corresponde, preparamos la cotización después.",
    };
  }

  if (input.monthlyInvestmentClp < MINIMUM_MONTHLY_INVESTMENT_CLP) {
    return {
      qualified: false,
      code: "bajo_umbral",
      reason: `La inversión mensual declarada está por debajo de ${MINIMUM_MONTHLY_INVESTMENT_CLP.toLocaleString("es-CL")} CLP, el mínimo para emitir una cotización automática.`,
      nextStep:
        "Agenda una reunión: podemos revisar juntos si el monto declarado está bien estimado.",
    };
  }

  return { qualified: true, serviceSlug: input.serviceSlug as ServiceSlug };
}

/** Cuánto le falta a una solicitud para calificar. Se muestra en la interfaz. */
export function qualificationGap(input: Partial<QualificationInput>): string[] {
  const missing: string[] = [];
  if (!input.serviceSlug) missing.push("servicio");
  if (!input.consent) missing.push("autorización");
  if (!input.investmentStage) missing.push("situación de inversión");
  if ((input.notes ?? "").trim().length < MINIMUM_NOTES) missing.push("contexto del proyecto");
  return missing;
}
