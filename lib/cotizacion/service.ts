import { integrationStatus, serverEnv } from "../env";
import { sendMail } from "../mail/resend";
import { quotationBlockedEmail, quotationEmail, quotationNoticeEmail } from "../mail/templates";
import { countQuotations, insertQuotation, updateQuotation } from "../store";
import {
  buildFolio,
  buildQuotationDocument,
  quotationFileName,
  renderQuotationHtml,
  renderQuotationPdf,
  renderQuotationText,
} from "./document";
import { qualifiesForQuotation, type Qualification } from "./policy";
import { rates, ratesReviewed } from "./rates";
import type { ServiceSlug } from "../services";

/** base64 en trozos: `String.fromCharCode(...bytes)` revienta con documentos largos. */
function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 8192;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export type QuotationInput = {
  name: string;
  email: string;
  phone: string;
  company: string;
  serviceSlug: string;
  notes: string;
  investmentStage: string;
  monthlyInvestmentClp: number;
  investmentChannels: string;
  consent: boolean;
  bookingId: string;
};

export type QuotationOutcome =
  | {
      ok: true;
      qualified: true;
      folio: string;
      totalClp: number;
      serviceName: string;
      emailed: boolean;
      emailError: string;
      studioNotified: boolean;
      mode: "produccion" | "verificacion";
    }
  | {
      ok: true;
      qualified: false;
      code: string;
      reason: string;
      nextStep: string;
      studioNotified: boolean;
    }
  | { ok: false; code: "base_de_datos"; message: string; retryable: boolean };

/**
 * Emite una cotización y la envía por correo.
 *
 * La regla del estudio se aplica en el servidor: si la persona todavía no
 * invierte, no se emiten montos. La solicitud igual queda registrada y se avisa
 * al estudio, porque un «no» automático no debería convertirse en un silencio.
 */
export async function requestQuotation(
  input: QuotationInput,
  context: { origin: string; now?: number },
): Promise<QuotationOutcome> {
  const now = context.now ?? Date.now();

  const qualification: Qualification = qualifiesForQuotation({
    investmentStage: input.investmentStage,
    monthlyInvestmentClp: input.monthlyInvestmentClp,
    serviceSlug: input.serviceSlug,
    notes: input.notes,
    consent: input.consent,
  });

  if (!qualification.qualified) {
    const recorded = await insertQuotation({
      id: newQuotationId(now),
      folio: null,
      bookingId: input.bookingId,
      name: input.name,
      email: input.email,
      phone: input.phone,
      company: input.company,
      serviceSlug: input.serviceSlug,
      notes: input.notes,
      investmentStage: input.investmentStage,
      monthlyInvestmentClp: input.monthlyInvestmentClp,
      investmentChannels: input.investmentChannels,
      qualifies: 0,
      reason: `${qualification.reason} (${qualification.code})`,
      status: "blocked",
    });

    let studioNotified = false;
    if (serverEnv.notifyTo) {
      const notice = quotationBlockedEmail({
        origin: context.origin,
        name: input.name,
        email: input.email,
        company: input.company,
        serviceSlug: input.serviceSlug,
        reason: qualification.reason,
        code: qualification.code,
        monthlyInvestmentClp: input.monthlyInvestmentClp,
        investmentStage: input.investmentStage,
      });
      const sent = await sendMail({
        to: serverEnv.notifyTo,
        subject: notice.subject,
        html: notice.html,
        text: notice.text,
        replyTo: input.email,
      });
      studioNotified = sent.ok;
    }

    // La falta de base de datos no debe ocultar la respuesta al visitante: el
    // motivo por el que no se emite una cotización no depende de guardarla.
    if (!recorded.ok) {
      console.error("No se pudo registrar la solicitud sin cotización", recorded.message);
    }

    return {
      ok: true,
      qualified: false,
      code: qualification.code,
      reason: qualification.reason,
      nextStep: qualification.nextStep,
      studioNotified,
    };
  }

  const reserved = await reserveFolio(input, now);
  if (!reserved.ok) return reserved;

  const rate = rates[qualification.serviceSlug];
  const document = buildQuotationDocument({
    folio: reserved.data.folio,
    issuedAt: now,
    serviceSlug: qualification.serviceSlug,
    client: {
      name: input.name,
      company: input.company,
      email: input.email,
      phone: input.phone,
    },
    scopeSummary: summarize(input.notes, rate.slug),
    notes: input.notes,
    ratesReviewed,
  });

  const pdf = renderQuotationPdf(document);
  const html = renderQuotationHtml(document, { origin: context.origin });
  const text = renderQuotationText(document);
  const attachmentName = quotationFileName(document);
  const email = quotationEmail({
    origin: context.origin,
    document,
    html,
    text,
    attachmentName,
  });

  const delivered = await sendMail({
    to: input.email,
    subject: email.subject,
    html: email.html,
    text: email.text,
    replyTo: serverEnv.notifyTo || undefined,
    attachments: [{ filename: attachmentName, content: toBase64(pdf) }],
  });

  await updateQuotation(reserved.data.id, {
    lines: JSON.stringify(document.lines),
    netClp: document.netClp,
    taxClp: document.taxClp,
    totalClp: document.totalClp,
    status: delivered.ok ? "sent" : "failed",
    providerId: delivered.ok ? delivered.id : "",
    deliveryError: delivered.ok ? "" : delivered.message,
    sentAt: delivered.ok ? new Date(now).toISOString() : null,
  });

  let studioNotified = false;
  if (serverEnv.notifyTo) {
    const notice = quotationNoticeEmail({
      origin: context.origin,
      document,
      ratesReviewed,
      clientEmail: input.email,
      investmentStage: input.investmentStage,
      monthlyInvestmentClp: input.monthlyInvestmentClp,
    });
    const sent = await sendMail({
      to: serverEnv.notifyTo,
      subject: notice.subject,
      html: notice.html,
      text: notice.text,
      replyTo: input.email,
    });
    studioNotified = sent.ok;
    if (!sent.ok) console.error("No se pudo avisar al estudio de la cotización", sent.message);
  }

  if (!delivered.ok) {
    console.error("La cotización no se pudo enviar", delivered.code, delivered.message);
  }

  return {
    ok: true,
    qualified: true,
    folio: document.folio,
    totalClp: document.totalClp,
    serviceName: document.service.name,
    emailed: delivered.ok,
    emailError: delivered.ok ? "" : delivered.message,
    studioNotified,
    mode: integrationStatus().mode,
  };
}

function newQuotationId(now: number): string {
  return `q-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

type Reservation = { ok: true; data: { id: string; folio: string } } | {
  ok: false;
  code: "base_de_datos";
  message: string;
  retryable: boolean;
};

/**
 * Aparta el folio antes de que exista el documento.
 *
 * El índice único sobre `folio` decide quién llega primero. Reservarlo antes de
 * enviar el correo evita el caso peor: un cliente con una cotización cuyo folio
 * ya pertenece a otra persona.
 */
async function reserveFolio(input: QuotationInput, now: number): Promise<Reservation> {
  const counted = await countQuotations();
  if (!counted.ok) {
    return { ok: false, code: "base_de_datos", message: counted.message, retryable: true };
  }

  const start = counted.data + 1;
  let lastMessage = "";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = newQuotationId(now);
    const folio = buildFolio(start + attempt, now);
    const created = await insertQuotation({
      id,
      folio,
      bookingId: input.bookingId,
      name: input.name,
      email: input.email,
      phone: input.phone,
      company: input.company,
      serviceSlug: input.serviceSlug,
      notes: input.notes,
      investmentStage: input.investmentStage,
      monthlyInvestmentClp: input.monthlyInvestmentClp,
      investmentChannels: input.investmentChannels,
      qualifies: 1,
      reason: "Cumple la condición de inversión declarada.",
      status: "pending",
    });
    if (created.ok) return { ok: true, data: { id, folio } };
    if (created.code !== "conflicto") {
      return { ok: false, code: "base_de_datos", message: created.message, retryable: created.code === "error" };
    }
    lastMessage = created.message;
  }

  return {
    ok: false,
    code: "base_de_datos",
    message: `No se pudo reservar un folio libre: ${lastMessage}`,
    retryable: true,
  };
}

/**
 * Resume el contexto declarado en algo que quepa en un párrafo del documento.
 *
 * Se queda con la primera frase y limita su largo: la cotización declara el
 * alcance del tarifario, no repite el formulario entero.
 */
export function summarize(notes: string, slug: ServiceSlug): string {
  const clean = notes.replace(/\s+/g, " ").trim();
  const firstSentence = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  const base = firstSentence.length > 20 ? firstSentence : clean;
  const trimmed = base.length > 220 ? `${base.slice(0, 217).trimEnd()}…` : base;
  const tail = trimmed.endsWith(".") ? "" : ".";
  return `${trimmed}${tail} Alcance base en ${rates[slug].stages.length} etapas, detallado más abajo.`;
}
