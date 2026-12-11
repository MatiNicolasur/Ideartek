import { agendaConfig } from "../agenda/slots";
import { googleCalendarLink } from "../agenda/calendar-link";
import { describeInstant, safeTimeZone, STUDIO_TIMEZONE } from "../agenda/time";
import type { QuotationDocument } from "../cotizacion/document";
import { formatClp } from "../cotizacion/rates";
import { services, type ServiceSlug } from "../services";

/**
 * Correos del circuito de contacto.
 *
 * Se maquetan con tablas y estilos en línea porque es lo único que sobrevive a
 * Outlook, y se mantiene la paleta del estudio: papel lila, tinta negro, morado
 * para las etiquetas y naranja para la acción.
 */

const INK = "#131214";
const PAPER = "#f6edf7";
const VIOLET = "#8a31da";
const TANGERINE = "#ea6024";
const MUTED = "#655b6b";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shell(options: {
  origin: string;
  folio: string;
  preheader: string;
  body: string;
  footer: string;
}): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#e9e0ee">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(options.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9e0ee;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${PAPER};border:1px solid #cbbcd4">
  <tr><td style="background:${INK};padding:26px 32px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font:700 22px/1 Arial,Helvetica,sans-serif;color:${PAPER};letter-spacing:.16em">IDEARTEK</td>
      <td align="right" style="font:10px 'Courier New',monospace;color:#c599ef;letter-spacing:.1em">${escapeHtml(options.folio)}</td>
    </tr></table>
  </td></tr>
  <tr><td style="background:${TANGERINE};height:8px;line-height:8px;font-size:0">&nbsp;</td></tr>
  ${options.body}
  <tr><td style="background:${INK};padding:20px 32px;font:10px/1.7 'Courier New',monospace;color:#c599ef;letter-spacing:.06em">
    IDEARTEK · ESTUDIO DIGITAL · CHILE<br/>
    <span style="color:#8a7f92">${options.footer}</span><br/>
    <a href="${escapeHtml(options.origin)}" style="color:#c599ef">${escapeHtml(options.origin.replace(/^https?:\/\//, ""))}</a>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

function heading(label: string): string {
  return `<div style="font:10px 'Courier New',monospace;color:${VIOLET};letter-spacing:.12em;margin-bottom:12px">${escapeHtml(label)}</div>`;
}

function rows(items: [string, string][]): string {
  return items
    .filter(([, value]) => value.length > 0)
    .map(
      ([label, value]) =>
        `<tr><td style="padding:7px 0;font:10px 'Courier New',monospace;color:${MUTED};letter-spacing:.06em;text-transform:uppercase;vertical-align:top;width:150px">${escapeHtml(label)}</td>` +
        `<td style="padding:7px 0;font:14px/1.5 Arial,Helvetica,sans-serif;color:${INK}">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
}

function bullets(items: string[]): string {
  return items
    .map(
      item =>
        `<tr><td style="padding:0 10px 8px 0;color:${TANGERINE};font:14px/1.5 Arial,Helvetica,sans-serif;vertical-align:top">✳</td>` +
        `<td style="padding:0 0 8px;color:${INK};font:14px/1.55 Arial,Helvetica,sans-serif">${escapeHtml(item)}</td></tr>`,
    )
    .join("");
}

/** Enlace para agregar la reunión al calendario propio del visitante. */
export { googleCalendarLink };

export type BookingEmailInput = {
  origin: string;
  name: string;
  email: string;
  company: string;
  serviceSlug: string;
  start: number;
  end: number;
  timezone: string;
  meetUrl: string;
  bookingId: string;
  investmentStage: string;
  monthlyInvestmentClp: number;
  message: string;
  diagnosticSlug: string;
};

function serviceName(slug: string): string {
  return slug in services ? services[slug as ServiceSlug].name : "Por definir en la reunión";
}

export function bookingConfirmationEmail(input: BookingEmailInput) {
  const timezone = safeTimeZone(input.timezone);
  const inStudioZone = describeInstant(input.start, STUDIO_TIMEZONE);
  const sameZone = timezone === STUDIO_TIMEZONE;
  const calendarLink = googleCalendarLink({
    title: `Ideartek · ${serviceName(input.serviceSlug)}`,
    details: `Reunión con Ideartek. Enlace de Google Meet: ${input.meetUrl}`,
    location: input.meetUrl,
    start: input.start,
    end: input.end,
  });

  const body = `
  <tr><td style="padding:34px 32px 0">
    ${heading("REUNIÓN CONFIRMADA")}
    <div style="font:400 32px/1.15 Georgia,serif;color:${INK};margin-bottom:14px">Nos vemos el ${escapeHtml(inStudioZone)}.</div>
    <div style="font:15px/1.65 Arial,Helvetica,sans-serif;color:${INK}">
      Hola ${escapeHtml(input.name.split(" ")[0] || input.name)}, tu reunión con Ideartek quedó agendada.
      Son ${agendaConfig.durationMinutes} minutos por Google Meet, sin costo y sin compromiso.
    </div>
    ${sameZone ? "" : `<div style="font:13px/1.6 Arial,Helvetica,sans-serif;color:${MUTED};margin-top:10px">La hora está expresada en la zona horaria de Chile (${escapeHtml(STUDIO_TIMEZONE)}).</div>`}
  </td></tr>

  <tr><td style="padding:26px 32px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-left:4px solid ${VIOLET};padding:0">
      <tr><td style="padding:20px 22px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${rows([
            ["Cuándo", `${inStudioZone} (hora de Chile)`],
            ["Duración", `${agendaConfig.durationMinutes} minutos`],
            ["Dónde", "Google Meet"],
            ["Tema", serviceName(input.serviceSlug)],
            ["Referencia", input.bookingId],
          ])}
        </table>
      </td></tr>
    </table>
  </td></tr>

  <tr><td style="padding:26px 32px 0">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:10px">
        <a href="${escapeHtml(input.meetUrl)}" style="display:inline-block;background:${TANGERINE};color:${INK};font:600 14px Arial,Helvetica,sans-serif;text-decoration:none;padding:15px 24px;border-radius:28px">Entrar a la reunión</a>
      </td>
      <td>
        <a href="${escapeHtml(calendarLink)}" style="display:inline-block;background:transparent;color:${INK};border:1px solid ${INK};font:600 14px Arial,Helvetica,sans-serif;text-decoration:none;padding:14px 22px;border-radius:28px">Agregar a mi calendario</a>
      </td>
    </tr></table>
    <div style="font:12px/1.6 Arial,Helvetica,sans-serif;color:${MUTED};margin-top:14px;word-break:break-all">
      Enlace directo: <a href="${escapeHtml(input.meetUrl)}" style="color:${VIOLET}">${escapeHtml(input.meetUrl)}</a>
    </div>
  </td></tr>

  <tr><td style="padding:30px 32px 0">
    ${heading("CÓMO APROVECHARLA")}
    <table role="presentation" cellpadding="0" cellspacing="0">
      ${bullets([
        "Revisamos dónde está tu negocio hoy y qué necesita tu web o tu tienda.",
        "Definimos juntos el alcance, el orden de los pasos y qué tendría sentido invertir primero.",
        "Si ya hiciste el diagnóstico en ideartek.cl, llévalo a mano: partimos desde ahí.",
      ])}
    </table>
  </td></tr>

  <tr><td style="padding:26px 32px 34px">
    <div style="font:13px/1.7 Arial,Helvetica,sans-serif;color:${MUTED};border-top:1px solid #d9cfe0;padding-top:18px">
      ¿Necesitas mover la reunión? Responde este correo y buscamos otro horario.
      También puedes escribirnos a la dirección desde la que te llegó este mensaje.
    </div>
  </td></tr>`;

  return {
    subject: `Reunión confirmada · ${inStudioZone}`,
    html: shell({
      origin: input.origin,
      folio: `REUNIÓN ${input.bookingId}`,
      preheader: `Tu reunión con Ideartek quedó agendada para el ${inStudioZone}.`,
      body,
      footer: `Reunión ${escapeHtml(input.bookingId)} · Confirmación automática de tu solicitud.`,
    }),
    text: [
      "IDEARTEK · REUNIÓN CONFIRMADA",
      "",
      `Nos vemos el ${inStudioZone} (hora de Chile).`,
      `Duración: ${agendaConfig.durationMinutes} minutos por Google Meet.`,
      `Tema: ${serviceName(input.serviceSlug)}`,
      `Referencia: ${input.bookingId}`,
      "",
      `Enlace de Google Meet: ${input.meetUrl}`,
      `Agregar a tu calendario: ${calendarLink}`,
      "",
      "CÓMO APROVECHARLA",
      " ✳ Revisamos dónde está tu negocio hoy y qué necesita tu web o tu tienda.",
      " ✳ Definimos el alcance, el orden de los pasos y qué tendría sentido invertir primero.",
      " ✳ Si ya hiciste el diagnóstico en ideartek.cl, llévalo a mano.",
      "",
      "¿Necesitas mover la reunión? Responde este correo y buscamos otro horario.",
      "",
      "Ideartek · Estudio digital · Chile",
    ].join("\n"),
  };
}

export function bookingNoticeEmail(input: BookingEmailInput) {
  const body = `
  <tr><td style="padding:34px 32px 0">
    ${heading("NUEVA REUNIÓN AGENDADA")}
    <div style="font:400 30px/1.15 Georgia,serif;color:${INK};margin-bottom:16px">${escapeHtml(input.company || input.name)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${rows([
        ["Cuándo", `${describeInstant(input.start, STUDIO_TIMEZONE)} · hora de Chile`],
        ["Nombre", input.name],
        ["Correo", input.email],
        ["Empresa", input.company],
        ["Servicio", serviceName(input.serviceSlug)],
        [
          "Inversión declarada",
          input.monthlyInvestmentClp > 0
            ? `${formatClp(input.monthlyInvestmentClp)} al mes · ${input.investmentStage}`
            : input.investmentStage || "No declarada",
        ],
        ["Diagnóstico previo", input.diagnosticSlug ? serviceName(input.diagnosticSlug) : "No lo hizo"],
        ["Meet", input.meetUrl],
        ["Referencia", input.bookingId],
      ])}
    </table>
    ${
      input.message
        ? `<div style="margin-top:20px;padding:16px 18px;background:#ffffff;border-left:4px solid ${TANGERINE};font:14px/1.6 Arial,Helvetica,sans-serif;color:${INK}">${escapeHtml(input.message)}</div>`
        : ""
    }
  </td></tr>`;

  return {
    subject: `Reunión agendada · ${input.company || input.name} · ${describeInstant(input.start, STUDIO_TIMEZONE)}`,
    html: shell({
      origin: input.origin,
      folio: `REUNIÓN ${input.bookingId}`,
      preheader: `${input.name} agendó una reunión para el ${describeInstant(input.start, STUDIO_TIMEZONE)}.`,
      body,
      footer: `Aviso interno · Reunión ${escapeHtml(input.bookingId)}.`,
    }),
    text: [
      "IDEARTEK · NUEVA REUNIÓN AGENDADA",
      `Cuándo: ${describeInstant(input.start, STUDIO_TIMEZONE)} (hora de Chile)`,
      `Nombre: ${input.name}`,
      `Correo: ${input.email}`,
      `Empresa: ${input.company}`,
      `Servicio: ${serviceName(input.serviceSlug)}`,
      `Inversión declarada: ${input.monthlyInvestmentClp > 0 ? `${formatClp(input.monthlyInvestmentClp)} al mes (${input.investmentStage})` : input.investmentStage || "no declarada"}`,
      `Meet: ${input.meetUrl}`,
      `Referencia: ${input.bookingId}`,
      "",
      input.message,
    ].join("\n"),
  };
}

export function quotationEmail(input: {
  origin: string;
  document: QuotationDocument;
  html: string;
  text: string;
  attachmentName: string;
}) {
  return {
    subject: `Cotización ${input.document.folio} · ${input.document.service.name} · Ideartek`,
    html: input.html,
    // Sin enlace público: el folio es correlativo y adivinable, así que el
    // documento viaja solo por correo y como adjunto.
    text: [input.text, "", `El resumen también va adjunto como ${input.attachmentName}.`].join("\n"),
  };
}

export function quotationNoticeEmail(input: {
  origin: string;
  document: QuotationDocument;
  ratesReviewed: boolean;
  clientEmail: string;
  investmentStage: string;
  monthlyInvestmentClp: number;
}) {
  const warning = input.ratesReviewed
    ? ""
    : `<tr><td style="padding:22px 32px 0">
        <div style="padding:16px 18px;background:#fff3e6;border-left:4px solid ${TANGERINE};font:14px/1.6 Arial,Helvetica,sans-serif;color:${INK}">
          <strong style="font-weight:600">El tarifario todavía es una propuesta.</strong><br/>
          Esta cotización salió con los valores de referencia de <code>lib/cotizacion/rates.ts</code>.
          Revísalos y cambia <code>ratesReviewed</code> a <code>true</code> para que esta advertencia desaparezca.
        </div>
      </td></tr>`;

  const body = `
  <tr><td style="padding:34px 32px 0">
    ${heading("COTIZACIÓN ENVIADA")}
    <div style="font:400 30px/1.15 Georgia,serif;color:${INK};margin-bottom:16px">${escapeHtml(input.document.client.company || input.document.client.name)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${rows([
        ["Folio", input.document.folio],
        ["Servicio", input.document.service.name],
        ["Total", `${formatClp(input.document.totalClp)} (IVA incluido)`],
        ["Contacto", `${input.document.client.name} · ${input.clientEmail}`],
        [
          "Inversión declarada",
          `${formatClp(input.monthlyInvestmentClp)} al mes · ${input.investmentStage}`,
        ],
        ["Contexto", input.document.scopeSummary],
      ])}
    </table>
  </td></tr>
  ${warning}`;

  return {
    subject: `Cotización enviada · ${input.document.folio} · ${input.document.client.company || input.document.client.name}`,
    html: shell({
      origin: input.origin,
      folio: input.document.folio,
      preheader: `Se envió la cotización ${input.document.folio}.`,
      body,
      footer: `Aviso interno · Cotización ${escapeHtml(input.document.folio)}.`,
    }),
    text: [
      "IDEARTEK · COTIZACIÓN ENVIADA",
      `Folio: ${input.document.folio}`,
      `Servicio: ${input.document.service.name}`,
      `Total: ${formatClp(input.document.totalClp)} (IVA incluido)`,
      `Contacto: ${input.document.client.name} · ${input.clientEmail}`,
      input.ratesReviewed
        ? ""
        : "AVISO: el tarifario sigue siendo una propuesta sin revisar (lib/cotizacion/rates.ts).",
    ].join("\n"),
  };
}

export function quotationBlockedEmail(input: {
  origin: string;
  name: string;
  email: string;
  company: string;
  serviceSlug: string;
  reason: string;
  code: string;
  monthlyInvestmentClp: number;
  investmentStage: string;
}) {
  const body = `
  <tr><td style="padding:34px 32px 0">
    ${heading("SOLICITUD DE COTIZACIÓN SIN EMITIR")}
    <div style="font:400 28px/1.15 Georgia,serif;color:${INK};margin-bottom:16px">${escapeHtml(input.company || input.name)}</div>
    <div style="font:15px/1.65 Arial,Helvetica,sans-serif;color:${INK}">
      Alguien pidió una cotización y no cumplió la condición para recibirla automáticamente.
      Conviene responderle y ofrecerle una reunión.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px">
      ${rows([
        ["Nombre", input.name],
        ["Correo", input.email],
        ["Empresa", input.company],
        ["Servicio pedido", serviceName(input.serviceSlug)],
        [
          "Inversión declarada",
          `${formatClp(input.monthlyInvestmentClp)} al mes · ${input.investmentStage || "sin declarar"}`,
        ],
        ["Motivo", `${input.reason} (${input.code})`],
      ])}
    </table>
  </td></tr>`;

  return {
    subject: `Cotización no emitida · ${input.company || input.name} · ${input.code}`,
    html: shell({
      origin: input.origin,
      folio: "SOLICITUD",
      preheader: `${input.name} pidió una cotización que no se emitió automáticamente.`,
      body,
      footer: "Aviso interno · Solicitud de cotización sin emitir.",
    }),
    text: [
      "IDEARTEK · SOLICITUD DE COTIZACIÓN SIN EMITIR",
      `Nombre: ${input.name}`,
      `Correo: ${input.email}`,
      `Empresa: ${input.company}`,
      `Servicio pedido: ${serviceName(input.serviceSlug)}`,
      `Inversión declarada: ${formatClp(input.monthlyInvestmentClp)} al mes (${input.investmentStage || "sin declarar"})`,
      `Motivo: ${input.reason} (${input.code})`,
    ].join("\n"),
  };
}
