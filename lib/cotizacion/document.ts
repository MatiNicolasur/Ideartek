import { services, type ServiceSlug } from "../services";
import { dayKeyOf } from "../agenda/slots";
import { PdfPage, buildPdf, palette, textWidth, wrapText } from "./pdf";
import { TAX_RATE, formatClp, rates, stageAmounts } from "./rates";

export type QuotationLine = { title: string; detail: string; amountClp: number };

export type QuotationDocument = {
  folio: string;
  issuedAt: number;
  validUntil: number;
  client: { name: string; company: string; email: string; phone: string };
  service: { slug: ServiceSlug; name: string; intro: string };
  scopeSummary: string;
  lines: QuotationLine[];
  monthly: boolean;
  netClp: number;
  taxClp: number;
  totalClp: number;
  includes: string[];
  excludes: string[];
  addons: { title: string; detail: string; amountClp: number; monthly: boolean }[];
  schedule: { title: string; detail: string }[];
  payment: string[];
  terms: string[];
  ratesReviewed: boolean;
};

export const QUOTATION_VALIDITY_DAYS = 15;

export type QuotationInput = {
  folio: string;
  issuedAt: number;
  serviceSlug: ServiceSlug;
  client: { name: string; company: string; email: string; phone: string };
  scopeSummary: string;
  notes: string;
  ratesReviewed: boolean;
};

export function buildQuotationDocument(input: QuotationInput): QuotationDocument {
  const rate = rates[input.serviceSlug];
  const service = services[input.serviceSlug];
  const lines = stageAmounts(rate);
  const netClp = rate.baseNetClp;
  const taxClp = Math.round(netClp * TAX_RATE);
  const totalClp = netClp + taxClp;
  const [weeksFrom, weeksTo] = rate.weeks;

  const schedule = rate.monthly
    ? [
        { title: "Activación", detail: "La primera etapa se activa dentro de los 5 días hábiles siguientes a la aprobación." },
        { title: "Ciclo mensual", detail: "Cada mes se cierra con una lectura de resultados y los ajustes del mes siguiente." },
      ]
    : [
        { title: "Inicio", detail: "Los plazos comienzan con el pago inicial y la recepción de los materiales acordados." },
        {
          title: "Duración estimada",
          detail:
            weeksFrom === weeksTo
              ? `Alrededor de ${weeksFrom} ${weeksFrom === 1 ? "semana" : "semanas"} de trabajo, con las revisiones incluidas.`
              : `Entre ${weeksFrom} y ${weeksTo} semanas de trabajo, con las revisiones incluidas.`,
        },
        { title: "Revisiones", detail: "Una ronda de ajustes por etapa, dentro del alcance descrito." },
      ];

  const payment = rate.monthly
    ? [
        "Honorarios mensuales, facturados por adelantado.",
        "La inversión en anuncios se paga directo a la plataforma y no forma parte de estos honorarios.",
        "El primer mes se paga al aprobar esta cotización.",
      ]
    : [
        "50% al aprobar esta cotización, para agendar el inicio.",
        "50% contra entrega conforme, antes de la puesta en marcha definitiva.",
        "Transferencia electrónica contra factura.",
      ];

  const terms = [
    `Valores expresados en pesos chilenos, netos, con IVA (${Math.round(TAX_RATE * 100)}%) desglosado aparte.`,
    `Cotización válida por ${QUOTATION_VALIDITY_DAYS} días corridos desde su emisión.`,
    "El alcance descrito es el que da origen a estos montos; un cambio de alcance se cotiza por separado.",
    "No incluye inversión publicitaria, licencias de terceros, dominios ni hosting.",
    "Los plazos se cuentan desde la recepción del pago inicial y de los materiales del cliente.",
    "Los datos entregados se usan únicamente para preparar y enviar esta cotización.",
  ];

  return {
    folio: input.folio,
    issuedAt: input.issuedAt,
    validUntil: input.issuedAt + QUOTATION_VALIDITY_DAYS * 24 * 60 * 60 * 1000,
    client: input.client,
    service: { slug: input.serviceSlug, name: service.name, intro: service.intro },
    scopeSummary: input.scopeSummary.trim() || input.notes.trim(),
    lines,
    monthly: Boolean(rate.monthly),
    netClp,
    taxClp,
    totalClp,
    includes: [...rate.includes],
    excludes: [...rate.excludes],
    addons: rate.addons.map(addon => ({
      title: addon.title,
      detail: addon.detail,
      amountClp: addon.netClp,
      monthly: Boolean(addon.monthly),
    })),
    schedule,
    payment,
    terms,
    ratesReviewed: input.ratesReviewed,
  };
}

export function quotationTotalLabel(document: QuotationDocument): string {
  return document.monthly ? "Total mensual" : "Total del proyecto";
}

const dateFormatter = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "America/Santiago",
});

export function formatQuotationDate(instant: number): string {
  return dateFormatter.format(new Date(instant));
}

/* ── Correo y página web ─────────────────────────────────────────────────── */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function htmlList(items: string[], marker: string, color: string): string {
  return items
    .map(
      item =>
        `<tr><td style="padding:0 10px 8px 0;color:${color};font:14px/1.5 Arial,Helvetica,sans-serif;vertical-align:top">${marker}</td>` +
        `<td style="padding:0 0 8px;color:#241d2b;font:14px/1.55 Arial,Helvetica,sans-serif">${escapeHtml(item)}</td></tr>`,
    )
    .join("");
}

/**
 * Vista del documento para el correo y para la página pública.
 *
 * Se usan tablas y estilos en línea porque es lo único que sobrevive a Outlook.
 */
export function renderQuotationHtml(document: QuotationDocument, options: { origin: string }): string {
  const rows = document.lines
    .map(
      (line, index) =>
        `<tr>` +
        `<td style="padding:16px 0;border-bottom:1px solid #d9cfe0;vertical-align:top">` +
        `<div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.08em">0${index + 1}</div>` +
        `<div style="font:600 16px/1.3 Arial,Helvetica,sans-serif;color:#131214;margin:6px 0 4px">${escapeHtml(line.title)}</div>` +
        `<div style="font:13px/1.5 Arial,Helvetica,sans-serif;color:#655b6b">${escapeHtml(line.detail)}</div>` +
        `</td>` +
        `<td style="padding:16px 0;border-bottom:1px solid #d9cfe0;text-align:right;vertical-align:top;font:600 16px/1.3 Arial,Helvetica,sans-serif;color:#131214;white-space:nowrap">${formatClp(line.amountClp)}</td>` +
        `</tr>`,
    )
    .join("");

  const addons = document.addons
    .map(
      addon =>
        `<tr><td style="padding:9px 0;border-bottom:1px solid #ece4f0;font:13px/1.5 Arial,Helvetica,sans-serif;color:#241d2b">` +
        `<strong style="font-weight:600">${escapeHtml(addon.title)}</strong> — ${escapeHtml(addon.detail)}</td>` +
        `<td style="padding:9px 0;border-bottom:1px solid #ece4f0;text-align:right;font:13px/1.5 Arial,Helvetica,sans-serif;color:#655b6b;white-space:nowrap">${formatClp(addon.amountClp)}${addon.monthly ? " /mes" : ""}</td></tr>`,
    )
    .join("");

  const schedule = document.schedule
    .map(
      item =>
        `<tr><td style="padding:10px 0;border-bottom:1px solid #ece4f0;vertical-align:top;width:150px;font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.06em;text-transform:uppercase">${escapeHtml(item.title)}</td>` +
        `<td style="padding:10px 0;border-bottom:1px solid #ece4f0;font:14px/1.55 Arial,Helvetica,sans-serif;color:#241d2b">${escapeHtml(item.detail)}</td></tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Cotización ${escapeHtml(document.folio)} · Ideartek</title></head>
<body style="margin:0;padding:0;background:#e9e0ee">
<div style="display:none;max-height:0;overflow:hidden">Cotización ${escapeHtml(document.folio)} para ${escapeHtml(document.client.company || document.client.name)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9e0ee;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#f6edf7;border:1px solid #cbbcd4">

  <tr><td style="background:#131214;padding:26px 32px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font:700 22px/1 Arial,Helvetica,sans-serif;color:#f6edf7;letter-spacing:.16em">IDEARTEK</td>
      <td align="right" style="font:10px 'Courier New',monospace;color:#c599ef;letter-spacing:.1em">COTIZACIÓN<br/>FOLIO ${escapeHtml(document.folio)}</td>
    </tr></table>
  </td></tr>

  <tr><td style="background:#ea6024;height:8px;line-height:8px;font-size:0">&nbsp;</td></tr>

  <tr><td style="padding:34px 32px 8px">
    <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.12em">PARA</div>
    <div style="font:600 21px/1.3 Arial,Helvetica,sans-serif;color:#131214;margin:10px 0 4px">${escapeHtml(document.client.company || document.client.name)}</div>
    <div style="font:14px/1.6 Arial,Helvetica,sans-serif;color:#655b6b">
      ${document.client.company ? `${escapeHtml(document.client.name)}<br/>` : ""}
      ${escapeHtml(document.client.email)}${document.client.phone ? `<br/>${escapeHtml(document.client.phone)}` : ""}
    </div>
    <div style="font:10px 'Courier New',monospace;color:#655b6b;letter-spacing:.06em;margin-top:18px">
      EMITIDA EL ${escapeHtml(formatQuotationDate(document.issuedAt)).toUpperCase()} ·
      VÁLIDA HASTA EL ${escapeHtml(formatQuotationDate(document.validUntil)).toUpperCase()}
    </div>
  </td></tr>

  <tr><td style="padding:22px 32px 0">
    <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.12em">SERVICIO</div>
    <div style="font:400 30px/1.15 Georgia,serif;color:#131214;margin:10px 0 10px">${escapeHtml(document.service.name)}</div>
    <div style="font:15px/1.6 Arial,Helvetica,sans-serif;color:#241d2b">${escapeHtml(document.scopeSummary)}</div>
  </td></tr>

  <tr><td style="padding:28px 32px 0">
    <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.12em;border-bottom:1px solid #131214;padding-bottom:10px">ALCANCE E INVERSIÓN</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px">
      <tr><td style="padding:6px 0;font:14px Arial,Helvetica,sans-serif;color:#655b6b">Neto</td>
          <td align="right" style="padding:6px 0;font:14px Arial,Helvetica,sans-serif;color:#241d2b;white-space:nowrap">${formatClp(document.netClp)}</td></tr>
      <tr><td style="padding:6px 0;font:14px Arial,Helvetica,sans-serif;color:#655b6b">IVA ${Math.round(TAX_RATE * 100)}%</td>
          <td align="right" style="padding:6px 0;font:14px Arial,Helvetica,sans-serif;color:#241d2b;white-space:nowrap">${formatClp(document.taxClp)}</td></tr>
      <tr><td style="padding:14px 0 0;font:600 15px Arial,Helvetica,sans-serif;color:#131214;border-top:1px solid #131214">${quotationTotalLabel(document)}${document.monthly ? " (IVA incluido)" : " (IVA incluido)"}</td>
          <td align="right" style="padding:14px 0 0;font:700 26px/1 Arial,Helvetica,sans-serif;color:#8a31da;border-top:1px solid #131214;white-space:nowrap">${formatClp(document.totalClp)}</td></tr>
    </table>
  </td></tr>

  <tr><td style="padding:30px 32px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td width="50%" valign="top" style="padding-right:14px">
        <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.1em;margin-bottom:12px">INCLUYE</div>
        <table role="presentation" cellpadding="0" cellspacing="0">${htmlList(document.includes, "✳", "#ea6024")}</table>
      </td>
      <td width="50%" valign="top" style="padding-left:14px">
        <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.1em;margin-bottom:12px">NO INCLUYE</div>
        <table role="presentation" cellpadding="0" cellspacing="0">${htmlList(document.excludes, "—", "#a99ea8")}</table>
      </td>
    </tr></table>
  </td></tr>

  <tr><td style="padding:30px 32px 0">
    <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.1em;margin-bottom:12px">PLAZOS</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${schedule}</table>
  </td></tr>

  <tr><td style="padding:26px 32px 0">
    <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.1em;margin-bottom:12px">FORMA DE PAGO</div>
    <table role="presentation" cellpadding="0" cellspacing="0">${htmlList(document.payment, "→", "#8a31da")}</table>
  </td></tr>

  <tr><td style="padding:26px 32px 0">
    <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.1em;margin-bottom:12px">ADICIONALES OPCIONALES</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${addons}</table>
    <div style="font:12px/1.5 Arial,Helvetica,sans-serif;color:#655b6b;margin-top:10px">No están incluidos en el total. Se suman solo si los apruebas.</div>
  </td></tr>

  <tr><td style="padding:26px 32px 0">
    <div style="font:10px 'Courier New',monospace;color:#8a31da;letter-spacing:.1em;margin-bottom:12px">CONDICIONES</div>
    <table role="presentation" cellpadding="0" cellspacing="0">${htmlList(document.terms, "·", "#a99ea8")}</table>
  </td></tr>

  <tr><td style="padding:28px 32px 34px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#131214"><tr>
      <td style="padding:22px 24px;font:14px/1.6 Arial,Helvetica,sans-serif;color:#f6edf7">
        <strong style="font-weight:600">¿Avanzamos?</strong><br/>
        Responde este correo o agenda una reunión y lo revisamos juntos.
      </td>
      <td align="right" style="padding:22px 24px;white-space:nowrap">
        <a href="${escapeHtml(options.origin)}/agenda" style="display:inline-block;background:#ea6024;color:#131214;font:600 13px Arial,Helvetica,sans-serif;text-decoration:none;padding:14px 22px;border-radius:26px">Agendar reunión</a>
      </td>
    </tr></table>
  </td></tr>

  <tr><td style="background:#131214;padding:20px 32px;font:10px/1.7 'Courier New',monospace;color:#c599ef;letter-spacing:.06em">
    IDEARTEK · ESTUDIO DIGITAL · CHILE<br/>
    <span style="color:#8a7f92">Cotización ${escapeHtml(document.folio)} · Documento generado automáticamente a partir de tu solicitud.</span>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export function renderQuotationText(document: QuotationDocument): string {
  const line = (label: string, value: string) => `${label.padEnd(22, " ")}${value}`;
  return [
    "IDEARTEK · COTIZACIÓN",
    `Folio ${document.folio}`,
    `Emitida el ${formatQuotationDate(document.issuedAt)} · válida hasta el ${formatQuotationDate(document.validUntil)}`,
    "",
    `CLIENTE: ${document.client.company || document.client.name}`,
    `         ${document.client.name} · ${document.client.email}${document.client.phone ? ` · ${document.client.phone}` : ""}`,
    "",
    `SERVICIO: ${document.service.name}`,
    document.scopeSummary,
    "",
    "ALCANCE E INVERSIÓN",
    ...document.lines.map((item, index) => ` 0${index + 1} ${item.title} — ${item.detail} … ${formatClp(item.amountClp)}`),
    "",
    line("Neto", formatClp(document.netClp)),
    line(`IVA ${Math.round(TAX_RATE * 100)}%`, formatClp(document.taxClp)),
    line(quotationTotalLabel(document), formatClp(document.totalClp)),
    "",
    "INCLUYE",
    ...document.includes.map(item => ` ✳ ${item}`),
    "",
    "NO INCLUYE",
    ...document.excludes.map(item => ` — ${item}`),
    "",
    "PLAZOS",
    ...document.schedule.map(item => ` ${item.title}: ${item.detail}`),
    "",
    "FORMA DE PAGO",
    ...document.payment.map(item => ` → ${item}`),
    "",
    "ADICIONALES OPCIONALES (no incluidos en el total)",
    ...document.addons.map(
      item => ` · ${item.title} — ${item.detail}: ${formatClp(item.amountClp)}${item.monthly ? " /mes" : ""}`,
    ),
    "",
    "CONDICIONES",
    ...document.terms.map(item => ` · ${item}`),
    "",
    "Ideartek · Estudio digital · Chile",
  ].join("\n");
}

/* ── PDF ─────────────────────────────────────────────────────────────────── */

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;

/**
 * Marcadores del PDF.
 *
 * Solo caracteres que existan en WinAnsi: la fuente estándar de PDF no tiene el
 * asterisco de ocho puntas de la marca ni la flecha «→», y los imprime como
 * «?». Las comprobaciones vigilan esta lista.
 */
export const pdfMarkers = {
  includes: "*",
  excludes: "\u2014",
  payment: "\u203a",
  terms: "\u00b7",
} as const;

/** Dibuja el documento completo en A4, abriendo páginas cuando hace falta. */
export function renderQuotationPdf(document: QuotationDocument): Uint8Array {
  const contentWidth = A4.width - MARGIN * 2;
  const pages: PdfPage[] = [];
  let page = new PdfPage(A4.width, A4.height);
  let y = A4.height;
  let pageNumber = 1;

  const footer = () => {
    page.line(MARGIN, 62, A4.width - MARGIN, 62, palette.hairline, 0.6);
    page.text(`IDEARTEK · COTIZACIÓN ${document.folio}`, MARGIN, 48, {
      size: 8,
      rgb: palette.muted,
    });
    const label = `Página ${pageNumber}`;
    page.text(label, A4.width - MARGIN - textWidth(label, 8), 48, { size: 8, rgb: palette.muted });
  };

  const startPage = (withBand: boolean) => {
    if (withBand) {
      page.rect(0, A4.height - 96, A4.width, 96, palette.ink);
      page.text("IDEARTEK", MARGIN, A4.height - 58, {
        size: 20,
        bold: true,
        rgb: palette.paper,
      });
      const tag = "ESTUDIO DIGITAL · CHILE";
      page.text(tag, A4.width - MARGIN - textWidth(tag, 8), A4.height - 40, {
        size: 8,
        rgb: palette.lilac,
      });
      page.rect(0, A4.height - 104, A4.width, 8, palette.tangerine);
      y = A4.height - 150;
    } else {
      y = A4.height - 72;
    }
  };

  const ensure = (needed: number) => {
    if (y - needed > 78) return;
    footer();
    pages.push(page);
    pageNumber += 1;
    page = new PdfPage(A4.width, A4.height);
    startPage(false);
  };

  const heading = (label: string) => {
    ensure(46);
    page.text(label.toUpperCase(), MARGIN, y, { size: 8, bold: true, rgb: palette.violet });
    y -= 12;
    page.line(MARGIN, y, A4.width - MARGIN, y, palette.ink, 0.8);
    y -= 20;
  };

  const body = (
    value: string,
    options: { size?: number; bold?: boolean; rgb?: [number, number, number]; indent?: number } = {},
  ) => {
    const size = options.size ?? 10;
    const indent = options.indent ?? 0;
    const lines = wrapText(value, contentWidth - indent, size, options.bold ? "F2" : "F1");
    ensure(lines.length * size * 1.45 + 4);
    for (const line of lines) {
      page.text(line, MARGIN + indent, y, { size, bold: options.bold, rgb: options.rgb });
      y -= size * 1.45;
    }
  };

  const bullet = (marker: string, value: string, markerColor: [number, number, number] = palette.tangerine) => {
    const size = 10;
    const lines = wrapText(value, contentWidth - 18, size);
    ensure(lines.length * size * 1.45 + 4);
    page.text(marker, MARGIN, y, { size, bold: true, rgb: markerColor });
    lines.forEach((line, index) => {
      page.text(line, MARGIN + 18, y, { size, rgb: palette.ink });
      if (index < lines.length - 1) y -= size * 1.45;
    });
    y -= size * 1.45 + 1;
  };

  // Encabezado y datos del documento.
  startPage(true);
  page.text("COTIZACIÓN", MARGIN, y, { size: 34, bold: true, rgb: palette.ink });
  const folio = `FOLIO ${document.folio}`;
  page.text(folio, A4.width - MARGIN - textWidth(folio, 9, "F2"), y - 2, {
    size: 9,
    bold: true,
    rgb: palette.violet,
  });
  y -= 26;
  page.text(
    `Emitida el ${formatQuotationDate(document.issuedAt)} · válida hasta el ${formatQuotationDate(document.validUntil)}`,
    MARGIN,
    y,
    { size: 9, rgb: palette.muted },
  );
  y -= 34;

  heading("Cliente");
  body(document.client.company || document.client.name, { size: 15, bold: true });
  y -= 2;
  const contact = [document.client.name, document.client.email, document.client.phone]
    .filter(Boolean)
    .join(" · ");
  body(contact, { rgb: palette.muted });
  y -= 16;

  heading("Servicio");
  body(document.service.name, { size: 15, bold: true, rgb: palette.violet });
  y -= 2;
  body(document.scopeSummary);
  y -= 16;

  heading("Alcance e inversión");
  document.lines.forEach((line, index) => {
    const amount = formatClp(line.amountClp);
    const detailLines = wrapText(line.detail, contentWidth - 30, 9);
    const blockHeight = 16 + detailLines.length * 13 + 16;
    ensure(blockHeight);
    page.text(`0${index + 1}`, MARGIN, y, { size: 8, bold: true, rgb: palette.violet });
    page.text(line.title, MARGIN + 22, y, { size: 11, bold: true });
    page.text(amount, A4.width - MARGIN - textWidth(amount, 11, "F2"), y, { size: 11, bold: true });
    y -= 15;
    detailLines.forEach(text => {
      page.text(text, MARGIN + 22, y, { size: 9, rgb: palette.muted });
      y -= 13;
    });
    y -= 8;
    page.line(MARGIN, y + 4, A4.width - MARGIN, y + 4, palette.hairline, 0.5);
    y -= 6;
  });

  // Bloque de totales.
  ensure(96);
  const totalsTop = y + 8;
  page.rect(A4.width - MARGIN - 250, totalsTop - 84, 250, 84, palette.paper);
  page.rect(A4.width - MARGIN - 250, totalsTop - 84, 4, 84, palette.violet);
  let totalsY = totalsTop - 24;
  const totalRow = (label: string, value: string, bold = false) => {
    page.text(label, A4.width - MARGIN - 232, totalsY, {
      size: bold ? 11 : 10,
      bold,
      rgb: bold ? palette.ink : palette.muted,
    });
    page.text(value, A4.width - MARGIN - 18 - textWidth(value, bold ? 14 : 10, bold ? "F2" : "F1"), totalsY, {
      size: bold ? 14 : 10,
      bold,
      rgb: bold ? palette.violet : palette.ink,
    });
    totalsY -= bold ? 22 : 18;
  };
  totalRow("Neto", formatClp(document.netClp));
  totalRow(`IVA ${Math.round(TAX_RATE * 100)}%`, formatClp(document.taxClp));
  totalRow(quotationTotalLabel(document), formatClp(document.totalClp), true);
  y = totalsTop - 100;

  heading("Incluye");
  document.includes.forEach(item => bullet(pdfMarkers.includes, item));
  y -= 10;

  heading("No incluye");
  document.excludes.forEach(item => bullet(pdfMarkers.excludes, item, palette.muted));
  y -= 10;

  heading("Plazos");
  document.schedule.forEach(item => {
    ensure(30);
    page.text(item.title.toUpperCase(), MARGIN, y, { size: 8, bold: true, rgb: palette.violet });
    y -= 13;
    body(item.detail, { rgb: palette.ink });
    y -= 6;
  });
  y -= 10;

  heading("Forma de pago");
  document.payment.forEach(item => bullet(pdfMarkers.payment, item, palette.violet));
  y -= 10;

  heading("Adicionales opcionales");
  body("No están incluidos en el total. Se suman solo si el cliente los aprueba.", {
    size: 9,
    rgb: palette.muted,
  });
  y -= 6;
  document.addons.forEach(addon => {
    ensure(28);
    const amount = `${formatClp(addon.amountClp)}${addon.monthly ? " /mes" : ""}`;
    page.text(addon.title, MARGIN, y, { size: 10, bold: true });
    page.text(amount, A4.width - MARGIN - textWidth(amount, 10), y, { size: 10, rgb: palette.ink });
    y -= 13;
    body(addon.detail, { size: 9, rgb: palette.muted, indent: 0 });
    y -= 6;
  });
  y -= 10;

  heading("Condiciones");
  document.terms.forEach(item => bullet(pdfMarkers.terms, item, palette.muted));
  y -= 16;

  // La banda de cierre necesita 64 puntos: con menos, el ascendente del titular
  // se sale por arriba y el texto queda cortado contra el borde negro.
  const bandHeight = 64;
  ensure(bandHeight + 8);
  page.rect(MARGIN, y - bandHeight, contentWidth, bandHeight, palette.ink);
  page.rect(MARGIN, y - bandHeight, 4, bandHeight, palette.tangerine);
  page.text("¿Avanzamos?", MARGIN + 22, y - 26, { size: 13, bold: true, rgb: palette.paper });
  page.text("Responde este correo o agenda una reunión en ideartek.cl/agenda", MARGIN + 22, y - 44, {
    size: 9,
    rgb: palette.lilac,
  });
  y -= bandHeight + 8;

  footer();
  pages.push(page);
  return buildPdf(pages);
}

/** Nombre del archivo adjunto, sin caracteres que molesten a los clientes de correo. */
export function quotationFileName(document: QuotationDocument): string {
  const slug = (document.client.company || document.client.name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40);
  return `ideartek-cotizacion-${document.folio.toLowerCase()}${slug ? `-${slug}` : ""}.pdf`;
}

/** Folio legible y ordenable: IDK-2026-0007. */
export function buildFolio(sequence: number, instant: number): string {
  const year = Number(dayKeyOf(instant).slice(0, 4));
  return `IDK-${year}-${String(sequence).padStart(4, "0")}`;
}
