/**
 * Verificación end-to-end del contacto, la agenda y la cotización.
 *
 * Habla con un servidor de desarrollo ya levantado, así que prueba el recorrido
 * real: validación, base de datos, creación de la reunión y emisión del
 * documento. Uso: node scripts/check-flujo.mjs [http://127.0.0.1:5173]
 */
import { DatabaseSync } from "node:sqlite";
import { readdirSync } from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
let checks = 0;
let failures = 0;

function ok(label, detail = "") {
  checks += 1;
  console.log(`  ok  ${label}${detail ? ` · ${detail}` : ""}`);
}

function bad(label, detail) {
  checks += 1;
  failures += 1;
  console.log(`  XX  ${label} · ${detail}`);
}

function expect(label, condition, detail = "") {
  if (condition) ok(label, detail);
  else bad(label, detail);
}

async function api(pathname, options = {}) {
  const response = await fetch(`${base}${pathname}`, {
    ...options,
    headers: { "content-type": "application/json", accept: "application/json", ...(options.headers ?? {}) },
  });
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

const email = `prueba-${Date.now().toString(36)}@ejemplo.cl`;
const baseBooking = {
  name: "Ana Pérez",
  email,
  phone: "+56 9 1111 2222",
  company: "Estudio Norte",
  serviceSlug: "desarrollo-web",
  message: "Tenemos una web antigua y queremos rehacerla para captar consultas.",
  investmentStage: "activo",
  monthlyInvestmentClp: 400000,
  investmentChannels: ["publicidad"],
  timezone: "America/Santiago",
  consent: true,
  source: "agenda",
  website: "",
};

console.log(`Flujo completo contra ${base}\n`);

/* ── 1. Disponibilidad ───────────────────────────────────────────────────── */

const availability = await api("/api/agenda/disponibilidad?dias=15");
expect("la disponibilidad responde", availability.status === 200, `HTTP ${availability.status}`);
if (availability.status !== 200) {
  console.error("\nSin agenda no se puede seguir. Revisa MOCK_INTEGRATIONS y la base de datos.");
  process.exit(1);
}

const days = availability.body.days ?? [];
const slots = days.flatMap(day => day.slots);
expect("hay días con franjas", days.length > 0, `${days.length} días`);
expect("hay franjas ofrecidas", slots.length > 0, `${slots.length} franjas`);
expect(
  "el modo de verificación se declara",
  availability.body.mode === "verificacion",
  `modo ${availability.body.mode}`,
);

const chosen = slots[0];
const chosenLabel = chosen.label;
ok("franja elegida para la prueba", chosenLabel);

/* ── 2. Validación ───────────────────────────────────────────────────────── */

const badEmail = await api("/api/agenda", {
  method: "POST",
  body: JSON.stringify({ ...baseBooking, email: "no-es-un-correo", startAt: chosen.start }),
});
expect("un correo inválido se rechaza", badEmail.status === 400, `HTTP ${badEmail.status}`);
expect("el error señala el campo", badEmail.body?.field === "email", `campo ${badEmail.body?.field}`);

const noConsent = await api("/api/agenda", {
  method: "POST",
  body: JSON.stringify({ ...baseBooking, consent: false, startAt: chosen.start }),
});
expect("sin autorización no se agenda", noConsent.status === 400, `HTTP ${noConsent.status}`);
expect("el error señala el consentimiento", noConsent.body?.field === "consent", `campo ${noConsent.body?.field}`);

const honeypot = await api("/api/agenda", {
  method: "POST",
  body: JSON.stringify({ ...baseBooking, website: "http://spam.example", startAt: chosen.start }),
});
expect("el campo trampa se rechaza", honeypot.status === 400, `HTTP ${honeypot.status}`);

const offGrid = await api("/api/agenda", {
  method: "POST",
  body: JSON.stringify({ ...baseBooking, startAt: Date.now() + 90 * 24 * 3600 * 1000 }),
});
expect("una franja fuera de la agenda se rechaza", offGrid.status === 409, `HTTP ${offGrid.status}`);
expect(
  "el motivo es que no se ofrece",
  offGrid.body?.code === "franja_no_ofrecida",
  `código ${offGrid.body?.code}`,
);

/* ── 3. Reserva real ─────────────────────────────────────────────────────── */

const booked = await api("/api/agenda", {
  method: "POST",
  body: JSON.stringify({ ...baseBooking, startAt: chosen.start }),
});
expect("la reunión se agenda", booked.status === 201, `HTTP ${booked.status}`);
if (booked.status !== 201) {
  console.error(JSON.stringify(booked.body, null, 2));
  process.exit(1);
}
expect("devuelve una referencia", typeof booked.body.bookingId === "string" && booked.body.bookingId.length > 4, booked.body.bookingId);
expect("devuelve un enlace de Meet", String(booked.body.meetUrl).includes("meet.google.com"), booked.body.meetUrl);
expect("confirma el envío del correo", booked.body.emailDelivered === true, `emailDelivered=${booked.body.emailDelivered}`);
expect("declara el modo de verificación", booked.body.mode === "verificacion", booked.body.mode);

const whenLabel = booked.body.whenLabel;
expect("describe la hora en palabras", typeof whenLabel === "string" && whenLabel.length > 5, whenLabel);

/* ── 4. La franja deja de ofrecerse ──────────────────────────────────────── */

const after = await api("/api/agenda/disponibilidad?dias=15");
const stillOffered = (after.body.days ?? [])
  .flatMap(day => day.slots)
  .some(slot => slot.start === chosen.start);
expect("la franja reservada ya no se ofrece", !stillOffered, `start=${chosen.start}`);

const twice = await api("/api/agenda", {
  method: "POST",
  body: JSON.stringify({ ...baseBooking, email: `otro-${email}`, startAt: chosen.start }),
});
expect("nadie más puede tomar la misma franja", twice.status === 409, `HTTP ${twice.status}`);
expect("el motivo es que está ocupada", twice.body?.code === "franja_ocupada", `código ${twice.body?.code}`);

/* ── 5. Cotización bloqueada ─────────────────────────────────────────────── */

const quotationBase = {
  name: "Ana Pérez",
  email,
  phone: "+56 9 1111 2222",
  company: "Estudio Norte",
  serviceSlug: "desarrollo-web",
  notes: "Tenemos una web antigua en WordPress y queremos rehacerla para captar más consultas.",
  investmentStage: "activo",
  monthlyInvestmentClp: 400000,
  investmentChannels: ["publicidad"],
  consent: true,
  bookingId: booked.body.bookingId,
  website: "",
};

const shortNotes = await api("/api/cotizacion", {
  method: "POST",
  body: JSON.stringify({ ...quotationBase, notes: "cotizar web" }),
});
expect("un contexto demasiado corto se rechaza", shortNotes.status === 400, `HTTP ${shortNotes.status}`);
expect("el error señala el contexto", shortNotes.body?.field === "notes", `campo ${shortNotes.body?.field}`);

const noInvestor = await api("/api/cotizacion", {
  method: "POST",
  body: JSON.stringify({ ...quotationBase, investmentStage: "ninguna", monthlyInvestmentClp: 0 }),
});
expect("quien no invierte recibe respuesta", noInvestor.status === 200, `HTTP ${noInvestor.status}`);
expect("no se emite cotización", noInvestor.body?.qualified === false, `qualified=${noInvestor.body?.qualified}`);
expect("el motivo se explica", noInvestor.body?.code === "no_invierte", `código ${noInvestor.body?.code}`);
expect(
  "se ofrece la reunión",
  /reuni[óo]n/i.test(String(noInvestor.body?.nextStep)),
  String(noInvestor.body?.nextStep).slice(0, 70),
);

const belowThreshold = await api("/api/cotizacion", {
  method: "POST",
  body: JSON.stringify({ ...quotationBase, monthlyInvestmentClp: 100000 }),
});
expect("por debajo del umbral no se emite", belowThreshold.body?.qualified === false, `HTTP ${belowThreshold.status}`);
expect("el motivo es el umbral", belowThreshold.body?.code === "bajo_umbral", `código ${belowThreshold.body?.code}`);

/* ── 6. Cotización emitida ───────────────────────────────────────────────── */

const issued = await api("/api/cotizacion", { method: "POST", body: JSON.stringify(quotationBase) });
expect("la cotización se emite", issued.status === 201, `HTTP ${issued.status}`);
if (issued.status !== 201) {
  console.error(JSON.stringify(issued.body, null, 2));
  process.exit(1);
}
expect("trae folio", /^IDK-\d{4}-\d{4}$/.test(String(issued.body.folio)), String(issued.body.folio));
expect("el total es neto más IVA", issued.body.totalClp === 890000 + 169100, `total ${issued.body.totalClp}`);
expect("declara el envío del correo", issued.body.emailed === true, `emailed=${issued.body.emailed}`);
expect("nombra el servicio", issued.body.serviceName === "Desarrollo web", String(issued.body.serviceName));

const second = await api("/api/cotizacion", {
  method: "POST",
  body: JSON.stringify({ ...quotationBase, serviceSlug: "ecommerce" }),
});
expect("una segunda cotización se emite", second.status === 201, `HTTP ${second.status}`);
expect(
  "el folio avanza",
  second.body?.folio !== issued.body.folio,
  `${issued.body.folio} → ${second.body?.folio}`,
);

/* ── 7. Persistencia ─────────────────────────────────────────────────────── */

const d1Dir = path.join(".wrangler", "state", "v3", "d1", "miniflare-D1DatabaseObject");
const dbFile = readdirSync(d1Dir).find(name => name.endsWith(".sqlite") && !name.startsWith("metadata"));
if (!dbFile) {
  bad("no se encontró la base local para comprobar la persistencia", d1Dir);
} else {
  const database = new DatabaseSync(path.join(d1Dir, dbFile));
  const booking = database
    .prepare("SELECT * FROM bookings WHERE id = ?")
    .get(booked.body.bookingId);
  expect("la reunión quedó guardada", Boolean(booking), booked.body.bookingId);
  if (booking) {
    expect("guarda la hora como epoch", typeof booking.start_at === "number", String(booking.start_at));
    expect("guarda el enlace de Meet", String(booking.meet_url).includes("meet.google.com"), booking.meet_url);
    expect("queda confirmada", booking.status === "confirmed", String(booking.status));
    expect("registra el consentimiento", booking.consent === 1, String(booking.consent));
    expect("registra el correo de confirmación", Boolean(booking.confirmation_sent_at), String(booking.confirmation_sent_at));
  }

  const quotation = database.prepare("SELECT * FROM quotations WHERE folio = ?").get(issued.body.folio);
  expect("la cotización quedó guardada", Boolean(quotation), String(issued.body.folio));
  if (quotation) {
    expect("guarda el estado de envío", quotation.status === "sent", String(quotation.status));
    expect("guarda los montos", quotation.total_clp === 1059100, String(quotation.total_clp));
    expect("guarda el detalle de etapas", JSON.parse(quotation.lines).length === 3, `${JSON.parse(quotation.lines).length} etapas`);
  }

  const blocked = database
    .prepare("SELECT * FROM quotations WHERE qualifies = 0 AND email = ?")
    .all(email);
  expect("las solicitudes sin emitir también se registran", blocked.length === 2, `${blocked.length} registros`);
  if (blocked.length) {
    expect("guardan el motivo", String(blocked[0].reason).length > 20, String(blocked[0].reason).slice(0, 60));
  }
  database.close();
}

console.log(
  failures === 0
    ? `\n${checks} comprobaciones del flujo, todas en verde.`
    : `\n${checks} comprobaciones, ${failures} con problemas.`,
);
process.exit(failures === 0 ? 0 : 1);
