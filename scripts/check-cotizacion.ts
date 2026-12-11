/**
 * Comprobación de la política de cotización, los montos y el documento.
 *
 * Escribe además una cotización de muestra en .tmp/ para revisarla a ojo.
 * Se ejecuta con: npm run check:cotizacion
 */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  MINIMUM_MONTHLY_INVESTMENT_CLP,
  qualifiesForQuotation,
  qualificationGap,
} from "../lib/cotizacion/policy";
import { rates, stageAmounts, taxOf } from "../lib/cotizacion/rates";
import { unmappableChars } from "../lib/cotizacion/pdf";
import {
  buildFolio,
  buildQuotationDocument,
  pdfMarkers,
  quotationFileName,
  renderQuotationHtml,
  renderQuotationPdf,
  renderQuotationText,
} from "../lib/cotizacion/document";
import type { ServiceSlug } from "../lib/services";
import { extractPdfPage, inspectPdf } from "./pdf-inspect";

let checks = 0;
function check(label: string, run: () => void) {
  run();
  checks += 1;
  console.log(`  ok  ${label}`);
}

const base = {
  investmentStage: "activo",
  monthlyInvestmentClp: 400_000,
  serviceSlug: "desarrollo-web",
  notes: "Tenemos una web antigua en WordPress y queremos rehacerla para captar consultas.",
  consent: true,
};

console.log("Cotización · política, montos y documento");

check("la solicitud completa sí califica", () => {
  const result = qualifiesForQuotation(base);
  assert.equal(result.qualified, true);
});

check("sin autorización no se envía nada", () => {
  const result = qualifiesForQuotation({ ...base, consent: false });
  assert.equal(result.qualified, false);
  assert.equal(result.qualified === false && result.code, "sin_consentimiento");
});

check("quien no invierte recibe la reunión, no precios", () => {
  for (const stage of ["ninguna", ""]) {
    const result = qualifiesForQuotation({ ...base, investmentStage: stage });
    assert.equal(result.qualified, false, `etapa "${stage}" no debería calificar`);
    assert.equal(result.qualified === false && result.code, "no_invierte");
    assert.match(result.qualified === false ? result.nextStep : "", /reuni[óo]n/i);
  }
});

check("la inversión ocasional tampoco califica", () => {
  const result = qualifiesForQuotation({ ...base, investmentStage: "ocasional" });
  assert.equal(result.qualified, false);
  assert.equal(result.qualified === false && result.code, "inversion_ocasional");
});

check("el umbral se respeta en el límite exacto", () => {
  const below = qualifiesForQuotation({
    ...base,
    monthlyInvestmentClp: MINIMUM_MONTHLY_INVESTMENT_CLP - 1,
  });
  assert.equal(below.qualified, false);
  assert.equal(below.qualified === false && below.code, "bajo_umbral");

  const exactly = qualifiesForQuotation({
    ...base,
    monthlyInvestmentClp: MINIMUM_MONTHLY_INVESTMENT_CLP,
  });
  assert.equal(exactly.qualified, true, "el mínimo exacto debe calificar");
});

check("sin contexto no se inventa un alcance", () => {
  const result = qualifiesForQuotation({ ...base, notes: "Hola, cotizar web." });
  assert.equal(result.qualified, false);
  assert.equal(result.qualified === false && result.code, "sin_contexto");
});

check("un servicio desconocido no califica", () => {
  const result = qualifiesForQuotation({ ...base, serviceSlug: "cohetes" });
  assert.equal(result.qualified, false);
  assert.equal(result.qualified === false && result.code, "sin_servicio");
});

check("la interfaz puede saber qué falta", () => {
  assert.deepEqual(qualificationGap({}), ["servicio", "autorización", "situación de inversión", "contexto del proyecto"]);
  assert.deepEqual(qualificationGap(base), []);
});

check("las etapas suman exactamente el total base", () => {
  for (const slug of Object.keys(rates) as ServiceSlug[]) {
    const rate = rates[slug];
    const stages = stageAmounts(rate);
    const total = stages.reduce((sum, stage) => sum + stage.amountClp, 0);
    assert.equal(total, rate.baseNetClp, `${slug}: las etapas suman ${total} y el base es ${rate.baseNetClp}`);
    for (const stage of stages) {
      assert.equal(stage.amountClp % 1000, 0, `${slug}: ${stage.title} no queda en miles`);
    }
  }
});

check("las proporciones de cada servicio suman 1", () => {
  for (const slug of Object.keys(rates) as ServiceSlug[]) {
    const total = rates[slug].stages.reduce((sum, stage) => sum + stage.share, 0);
    assert.ok(Math.abs(total - 1) < 1e-9, `${slug}: las proporciones suman ${total}`);
  }
});

check("el IVA se calcula sobre el neto", () => {
  assert.equal(taxOf(890_000), 169_100);
});

check("el folio es ordenable y estable", () => {
  const instant = Date.parse("2026-09-30T20:58:00-03:00");
  assert.equal(buildFolio(7, instant), "IDK-2026-0007");
  assert.equal(buildFolio(1234, instant), "IDK-2026-1234");
});

check("el documento cuadra sus totales y su vigencia", () => {
  const issuedAt = Date.parse("2026-09-30T20:58:00-03:00");
  const document = buildQuotationDocument({
    folio: "IDK-2026-0007",
    issuedAt,
    serviceSlug: "desarrollo-web",
    client: { name: "Ana Pérez", company: "Estudio Norte", email: "ana@norte.cl", phone: "+56 9 1111 2222" },
    scopeSummary: "Rehacer la web para ordenar la oferta y captar consultas.",
    notes: "web antigua",
    ratesReviewed: false,
  });
  assert.equal(document.netClp + document.taxClp, document.totalClp);
  assert.equal(
    document.lines.reduce((sum, line) => sum + line.amountClp, 0),
    document.netClp,
  );
  assert.equal(document.validUntil - document.issuedAt, 15 * 24 * 60 * 60 * 1000);
});

check("el HTML y el texto llevan folio, montos y condiciones", () => {
  const issuedAt = Date.parse("2026-09-30T20:58:00-03:00");
  const document = buildQuotationDocument({
    folio: "IDK-2026-0007",
    issuedAt,
    serviceSlug: "ecommerce",
    client: { name: "Ana Pérez", company: "Estudio Norte", email: "ana@norte.cl", phone: "" },
    scopeSummary: "Tienda con 40 productos y retiro en tienda.",
    notes: "tienda",
    ratesReviewed: false,
  });
  const html = renderQuotationHtml(document, { origin: "https://ideartek.cl" });
  const text = renderQuotationText(document);
  for (const needle of ["IDK-2026-0007", "Estudio Norte", "$1.450.000", "IVA 19%", "Estudio digital"]) {
    assert.ok(html.includes(needle) || text.includes(needle), `falta "${needle}"`);
  }
  assert.ok(html.includes("https://ideartek.cl/agenda"), "el correo debe invitar a agendar");
  assert.ok(!html.includes("<script"), "el correo no debe llevar scripts");
});

check("el documento escapa el HTML del cliente", () => {
  const document = buildQuotationDocument({
    folio: "IDK-2026-0008",
    issuedAt: Date.now(),
    serviceSlug: "desarrollo-web",
    client: { name: "<script>alert(1)</script>", company: "A & B", email: "a@b.cl", phone: "" },
    scopeSummary: "Prueba",
    notes: "prueba",
    ratesReviewed: false,
  });
  const html = renderQuotationHtml(document, { origin: "https://ideartek.cl" });
  assert.ok(!html.includes("<script>alert(1)</script>"), "el nombre del cliente llegó sin escapar");
  assert.ok(html.includes("A &amp; B"), "el ampersand debe ir escapado");
});

check("el PDF tiene estructura válida", () => {
  const document = buildQuotationDocument({
    folio: "IDK-2026-0009",
    issuedAt: Date.parse("2026-09-30T20:58:00-03:00"),
    serviceSlug: "captacion-digital",
    client: { name: "Ana Pérez", company: "Estudio Norte", email: "ana@norte.cl", phone: "+56 9 1111 2222" },
    scopeSummary: "Conectar campañas, páginas de destino y medición de consultas.",
    notes: "captación",
    ratesReviewed: false,
  });
  const bytes = renderQuotationPdf(document);
  const head = String.fromCharCode(...bytes.slice(0, 8));
  const tail = String.fromCharCode(...bytes.slice(-6));
  assert.equal(head, "%PDF-1.4");
  assert.ok(tail.includes("%%EOF"), "el PDF debe cerrar con %%EOF");
  const raw = String.fromCharCode(...bytes);
  assert.ok(raw.includes("/Type /Catalog"), "falta el catálogo");
  assert.ok(raw.includes("startxref"), "falta la tabla de referencias");
  assert.equal(quotationFileName(document), "ideartek-cotizacion-idk-2026-0009-estudio-norte.pdf");
});

check("ningún texto se sale de los márgenes ni pisa a otro", () => {
  let inspectedPages = 0;
  for (const slug of ["desarrollo-web", "ecommerce", "captacion-digital", "paid-media"] as ServiceSlug[]) {
    const document = buildQuotationDocument({
      folio: "IDK-2026-0100",
      issuedAt: Date.parse("2026-09-30T20:58:00-03:00"),
      serviceSlug: slug,
      client: {
        name: "Ana Pérez Soto",
        company: "Estudio Norte SpA",
        email: "ana@estudionorte.cl",
        phone: "+56 9 1111 2222",
      },
      scopeSummary:
        "Rehacer la presencia digital del estudio para ordenar la oferta, explicar el valor de cada servicio y convertir las visitas en consultas calificadas.",
      notes: "contexto",
      ratesReviewed: false,
    });
    const inspection = inspectPdf(renderQuotationPdf(document));
    assert.ok(inspection.pages.length >= 1, `${slug}: el PDF no tiene páginas`);

    for (const [index, page] of inspection.pages.entries()) {
      inspectedPages += 1;
      const label = `${slug} página ${index + 1}`;
      assert.equal(page.width, 595.28);
      assert.equal(page.height, 841.89);
      assert.ok(page.texts.length > 4, `${label}: casi no hay texto`);

      for (const item of page.texts) {
        assert.ok(
          item.x >= 47.5,
          `${label}: "${item.text}" arranca en x=${item.x.toFixed(1)}, fuera del margen`,
        );
        assert.ok(
          item.x + item.width <= page.width - 47.5,
          `${label}: "${item.text}" termina en ${(item.x + item.width).toFixed(1)} y se sale del margen derecho`,
        );
        assert.ok(item.y > 30 && item.y < page.height, `${label}: "${item.text}" está en y=${item.y}`);
      }

      // Dos textos con la misma línea base no pueden solaparse en horizontal.
      const byBaseline = new Map<number, typeof page.texts>();
      for (const item of page.texts) {
        const key = Math.round(item.y * 2) / 2;
        byBaseline.set(key, [...(byBaseline.get(key) ?? []), item]);
      }
      for (const [baseline, items] of byBaseline) {
        const sorted = [...items].sort((a, b) => a.x - b.x);
        for (let index = 1; index < sorted.length; index += 1) {
          const previous = sorted[index - 1];
          const current = sorted[index];
          assert.ok(
            previous.x + previous.width <= current.x + 0.6,
            `${label}: "${previous.text}" y "${current.text}" se pisan en y=${baseline}`,
          );
        }
      }
    }
  }
  assert.ok(inspectedPages >= 5, `se esperaban varias páginas revisadas, hubo ${inspectedPages}`);
});

check("ni el texto ni los marcadores del PDF usan caracteres imposibles", () => {
  // Un carácter fuera de WinAnsi se imprime como «?» o como una caja. Las
  // flechas «→» y el asterisco de ocho puntas de la marca ya cayeron aquí una
  // vez: la lista de marcadores queda bajo vigilancia.
  for (const [name, marker] of Object.entries(pdfMarkers)) {
    assert.deepEqual(
      unmappableChars(marker),
      [],
      `el marcador «${name}» (${marker}) no se puede imprimir`,
    );
  }

  const document = buildQuotationDocument({
    folio: "IDK-2026-0101",
    issuedAt: Date.parse("2026-09-30T20:58:00-03:00"),
    serviceSlug: "desarrollo-web",
    client: {
      name: "Ana Pérez Muñoz",
      company: "Estudio Norte — Diseño & Co.",
      email: "ana@norte.cl",
      phone: "+56 9 1111 2222",
    },
    scopeSummary: "Cambio de plataforma en el sitio, con «énfasis» en la medición.",
    notes: "contexto",
    ratesReviewed: false,
  });

  const strings = [
    document.folio,
    document.client.name,
    document.client.company,
    document.client.email,
    document.scopeSummary,
    document.service.name,
    document.service.intro,
    ...document.lines.flatMap(line => [line.title, line.detail]),
    ...document.includes,
    ...document.excludes,
    ...document.addons.flatMap(addon => [addon.title, addon.detail]),
    ...document.schedule.flatMap(item => [item.title, item.detail]),
    ...document.payment,
    ...document.terms,
  ];

  for (const value of strings) {
    assert.deepEqual(unmappableChars(value), [], `«${value}» no se puede imprimir tal cual`);
  }

  const inspection = inspectPdf(renderQuotationPdf(document));
  const printed = inspection.pages.flatMap(page => page.texts.map(item => item.text)).join(" ");
  assert.ok(/P[eé]rez/.test(printed), "el acento de Pérez debe sobrevivir");
  assert.ok(printed.includes("Muñoz"), "la eñe debe sobrevivir");
  assert.ok(!printed.includes("\u2192"), "la flecha «→» no puede llegar al PDF");
  assert.ok(!printed.includes("\u2733"), "el asterisco de la marca no puede llegar al PDF");
});

check("la banda de cierre no corta su propio titular", () => {
  // El texto se dibuja encima de la banda; si la banda es más baja que el
  // ascendente del titular, la primera línea queda partida por el borde negro.
  const document = buildQuotationDocument({
    folio: "IDK-2026-0102",
    issuedAt: Date.parse("2026-09-30T20:58:00-03:00"),
    serviceSlug: "desarrollo-web",
    client: { name: "Ana Pérez", company: "Norte", email: "ana@norte.cl", phone: "" },
    scopeSummary: "Cambio de plataforma.",
    notes: "contexto",
    ratesReviewed: false,
  });
  const inspection = inspectPdf(renderQuotationPdf(document));
  const last = inspection.pages[inspection.pages.length - 1];
  const closing = last.texts.find(item => item.text.startsWith("¿Avanzamos"));
  assert.ok(closing, "la banda de cierre debe existir");

  // La banda mide 64 de alto y su titular se dibuja 26 puntos por debajo del
  // borde superior. El ascendente tiene que caber en ese margen.
  const bandTop = closing.y + 26;
  const ascender = closing.size * 0.72;
  assert.ok(
    closing.y + ascender <= bandTop,
    `el titular sobresale ${(closing.y + ascender - bandTop).toFixed(1)} puntos por sobre la banda`,
  );
});

// Muestras para revisar a ojo.
const outDir = path.join(".tmp", "muestras");
mkdirSync(outDir, { recursive: true });
const sample = buildQuotationDocument({
  folio: "IDK-2026-0007",
  issuedAt: Date.parse("2026-09-30T20:58:00-03:00"),
  serviceSlug: "desarrollo-web",
  client: {
    name: "Ana Pérez",
    company: "Estudio Norte",
    email: "ana@estudionorte.cl",
    phone: "+56 9 1111 2222",
  },
  scopeSummary:
    "Rehacer la web de Estudio Norte para ordenar la oferta de servicios, explicar el valor del estudio y convertir las visitas en consultas.",
  notes: "web antigua",
  ratesReviewed: false,
});
writeFileSync(path.join(outDir, "cotizacion-muestra.pdf"), renderQuotationPdf(sample));
writeFileSync(
  path.join(outDir, "cotizacion-muestra.html"),
  renderQuotationHtml(sample, { origin: "https://ideartek.cl" }),
);

// Una página por archivo: en este entorno no hay visor que salte de página.
const sampleBytes = renderQuotationPdf(sample);
const samplePages = inspectPdf(sampleBytes).pages.length;
for (let index = 0; index < samplePages; index += 1) {
  writeFileSync(
    path.join(outDir, `cotizacion-muestra-p${index + 1}.pdf`),
    extractPdfPage(sampleBytes, index),
  );
}
console.log(`\n${checks} comprobaciones de cotización en verde.`);
console.log(`Muestra de ${samplePages} páginas en ${outDir}/cotizacion-muestra.pdf`);
