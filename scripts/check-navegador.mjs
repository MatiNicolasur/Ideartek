/**
 * Verificación en un navegador real, sin dependencias.
 *
 * Se lanza Chrome en modo headless y se habla con él por el protocolo de
 * DevTools usando el WebSocket que ya trae Node. Comprueba lo que el servidor
 * no puede: que la persona pueda elegir un horario, enviar el formulario, ver
 * la confirmación, pedir la cotización y que nada se desborde en móvil.
 *
 * Uso: node scripts/check-navegador.mjs [http://127.0.0.1:5173]
 */
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile = path.join(".tmp", `chrome-perfil-${process.pid}`);
const port = 9333 + (process.pid % 200);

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

// Perfil único por corrida: un Chrome que quedó vivo no bloquea la siguiente.
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
} catch {
  /* un proceso anterior todavía lo tiene abierto */
}


const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--no-sandbox",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--window-size=1440,900",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);

let chromeError = "";
chrome.stderr.on("data", chunk => {
  chromeError += chunk.toString();
});

async function debuggerUrl() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      const payload = await response.json();
      if (payload.webSocketDebuggerUrl) return payload.webSocketDebuggerUrl;
    } catch {
      /* todavía no escucha */
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Chrome no abrió el puerto de depuración.\n${chromeError.slice(-500)}`);
}

/** Cliente mínimo del protocolo: un id por mensaje y una promesa por respuesta. */
class Session {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    socket.addEventListener("message", event => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.socket.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Sin respuesta a ${method}`));
        }
      }, 30000);
    });
  }
}

const wsUrl = await debuggerUrl();
const socket = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
const cdp = new Session(socket);

const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
await cdp.send("Page.enable", {}, sessionId);
await cdp.send("Runtime.enable", {}, sessionId);

const consoleErrors = [];
socket.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  if (message.method === "Runtime.exceptionThrown") {
    consoleErrors.push(message.params?.exceptionDetails?.exception?.description ?? "excepción");
  }
  if (message.method === "Runtime.consoleAPICalled" && message.params?.type === "error") {
    consoleErrors.push(message.params.args?.map(arg => arg.value ?? arg.description).join(" "));
  }
});

async function evaluate(expression) {
  const result = await cdp.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sessionId,
  );
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? "falló la evaluación");
  }
  return result.result.value;
}

async function goto(url) {
  await cdp.send("Page.navigate", { url }, sessionId);
  await waitFor("document.readyState === 'complete'", 20000);
}

async function waitFor(expression, timeout = 15000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    try {
      if (await evaluate(expression)) return true;
    } catch {
      /* la página puede estar navegando */
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  return false;
}

/** Rellena un campo controlado por React con el setter nativo. */
const fill = (selector, value) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`;

console.log(`Verificación en Chrome headless contra ${base}\n`);

try {
  /* ── Cierre de la landing ──────────────────────────────────────────────── */

  await goto(`${base}/`);
  await waitFor("!!document.querySelector('.studio-contact-block')");
  expect(
    "el bloque de contacto está en la landing",
    await evaluate("!!document.querySelector('.studio-contact-block')"),
  );

  const slotsShown = await waitFor("document.querySelectorAll('.contact-slot').length > 0", 20000);
  expect("el cierre muestra horarios reales", slotsShown, `${await evaluate("document.querySelectorAll('.contact-slot').length")} horarios`);

  const firstSlotLabel = await evaluate(
    "document.querySelector('.contact-slot')?.getAttribute('aria-label') ?? ''",
  );
  expect("cada horario se anuncia con su día", /Agendar para el/.test(firstSlotLabel), firstSlotLabel);

  const slotHref = await evaluate("document.querySelector('.contact-slot')?.getAttribute('href') ?? ''");
  expect("el horario enlaza a la agenda", slotHref.startsWith("/agenda?t="), slotHref);

  /* ── Agenda: elegir horario y reservar ─────────────────────────────────── */

  // Se entra por el mismo enlace que ofrece el cierre, con su horario.
  await goto(`${base}${slotHref}`);
  const daysLoaded = await waitFor("document.querySelectorAll('.agenda-day').length > 0", 20000);
  expect("la agenda carga sus días", daysLoaded, `${await evaluate("document.querySelectorAll('.agenda-day').length")} días`);
  expect("los horarios aparecen", (await evaluate("document.querySelectorAll('.agenda-time').length")) > 0);

  const preselected = await evaluate(
    `document.querySelector('.agenda-time[aria-pressed="true"]')?.textContent ?? ''`,
  );
  expect("el horario del enlace llega preseleccionado", preselected.length > 0, preselected);

  const openedDay = await evaluate(
    `document.querySelector('.agenda-day[aria-pressed="true"]')?.textContent ?? ''`,
  );
  const requestedLabel = slotHref ? firstSlotLabel.replace("Agendar para el ", "") : "";
  expect(
    "se abre el día al que pertenece ese horario",
    openedDay.length > 0 && requestedLabel.startsWith(openedDay.replace(/\d+ horas?$/, "").trim().toLowerCase().slice(0, 3)),
    `${openedDay.trim()} para ${requestedLabel}`,
  );

  // Se confirma el horario preseleccionado sin tocar nada más.
  await evaluate("document.querySelector('.agenda-time').click()");
  await waitFor("!!document.querySelector('.agenda-time[aria-pressed=\"true\"]')");
  expect(
    "elegir un horario lo marca",
    await evaluate("!!document.querySelector('.agenda-time[aria-pressed=\"true\"]')"),
  );
  const selectionText = await evaluate("document.querySelector('.agenda-selection')?.textContent ?? ''");
  expect("la selección se anuncia en texto", /Elegiste el/.test(selectionText), selectionText.slice(0, 60));

  const stamp = Date.now().toString(36);
  await evaluate(fill('[data-field="name"]', "Ana Pérez"));
  await evaluate(fill('[data-field="email"]', `navegador-${stamp}@ejemplo.cl`));
  await evaluate(fill('[data-field="company"]', "Estudio Norte"));
  await evaluate(
    fill('[data-field="message"]', "Tenemos una web antigua y queremos rehacerla para captar consultas."),
  );
  await evaluate(
    "document.querySelector('input[name=\"investmentStage\"][value=\"activo\"]').click()",
  );
  await evaluate("document.querySelector('.agenda-consent input').click()");
  expect(
    "el consentimiento queda marcado",
    await evaluate("document.querySelector('.agenda-consent input').checked"),
  );

  await evaluate("document.querySelector('.agenda-submit button[type=submit]').click()");
  const confirmed = await waitFor("!!document.querySelector('#reunion-confirmada')", 25000);
  expect("la reunión se confirma en pantalla", confirmed);

  if (confirmed) {
    const meetHref = await evaluate(
      "document.querySelector('.agenda-confirmed-actions a[href*=\"meet.google.com\"]')?.href ?? ''",
    );
    expect("se muestra el enlace de Meet", meetHref.includes("meet.google.com"), meetHref);
    const reference = await evaluate("document.querySelector('.agenda-confirmed strong')?.textContent ?? ''");
    expect("se muestra la referencia", /^R-[A-Z0-9]+/.test(reference), reference);
    const calendarHref = await evaluate(
      "document.querySelector('.agenda-confirmed-actions a[href*=\"calendar.google.com\"]')?.href ?? ''",
    );
    expect("se ofrece agregar al calendario", calendarHref.includes("calendar.google.com"));
  }

  /* ── Cotización desde la misma página ──────────────────────────────────── */

  await evaluate("document.querySelector('#cotizacion').scrollIntoView()");
  await evaluate(fill('#cotizacion select', 'desarrollo-web'));
  await evaluate(
    fill(
      '#cotizacion textarea',
      "Tenemos una web antigua en WordPress, con 12 servicios distintos, y queremos rehacerla para captar consultas.",
    ),
  );
  await evaluate(fill('#cotizacion input[inputmode="numeric"]', "400000"));
  await evaluate("document.querySelector('#cotizacion input[value=\"activo\"]').click()");
  await evaluate("document.querySelector('#cotizacion .agenda-consent input').click()");
  await evaluate("document.querySelector('#cotizacion .agenda-submit button[type=submit]').click()");

  const issued = await waitFor(
    "/COTIZACIÓN ENVIADA|Todavía no corresponde/.test(document.querySelector('#cotizacion')?.textContent ?? '')",
    25000,
  );
  expect("la cotización responde en pantalla", issued);
  const quotationText = await evaluate("document.querySelector('#cotizacion')?.textContent ?? ''");
  expect("se muestra el folio emitido", /IDK-\d{4}-\d{4}/.test(quotationText), (quotationText.match(/IDK-\d{4}-\d{4}/) ?? [""])[0]);

  /* ── Móvil: nada se desborda ───────────────────────────────────────────── */

  await cdp.send(
    "Emulation.setDeviceMetricsOverride",
    { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
    sessionId,
  );
  await new Promise(resolve => setTimeout(resolve, 600));

  for (const [label, url] of [
    ["la landing", `${base}/`],
    ["la agenda", `${base}/agenda`],
    ["el diagnóstico", `${base}/diagnostico`],
  ]) {
    await goto(url);
    await new Promise(resolve => setTimeout(resolve, 900));
    const overflow = await evaluate(
      "Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth",
    );
    expect(`${label} no se desborda a 390 px`, overflow <= 1, `${overflow} px de más`);
  }

  await cdp.send("Emulation.clearDeviceMetricsOverride", {}, sessionId);

  /* ── El cierre es visible al llegar, no tras pasar de largo ────────────── */

  await cdp.send(
    "Emulation.setEmulatedMedia",
    { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] },
    sessionId,
  );
  await goto(`${base}/`);
  await evaluate("document.querySelector('#contacto').scrollIntoView({block:'start'})");
  await new Promise(resolve => setTimeout(resolve, 1800));
  const doors = await evaluate(`(() => {
    const options = [...document.querySelectorAll('.contact-option')];
    if (options.length !== 3) return { ok: false, why: options.length + ' accesos' };
    const hidden = options.filter(option => {
      const style = getComputedStyle(option);
      return Number(style.opacity) < 0.95
        || option.closest('[inert]') !== null
        || option.getBoundingClientRect().height < 40;
    });
    return { ok: hidden.length === 0, why: hidden.length + ' invisibles' };
  })()`);
  expect("los tres accesos se ven apenas aparece el cierre", doors.ok, doors.why);

  const slotsFocusable = await evaluate(`(() => {
    const slots = [...document.querySelectorAll('.contact-slot')];
    if (!slots.length) return { ok: false, why: 'no hay horarios' };
    return { ok: slots.every(slot => slot.tabIndex >= 0 && !slot.closest('[inert]')), why: '' };
  })()`);
  expect("los horarios del cierre son navegables con teclado", slotsFocusable.ok, slotsFocusable.why);

  /* ── Movimiento reducido ───────────────────────────────────────────────── */

  await cdp.send(
    "Emulation.setEmulatedMedia",
    { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
    sessionId,
  );
  await goto(`${base}/`);
  await evaluate("document.querySelector('#contacto').scrollIntoView({block:'start'})");
  await new Promise(resolve => setTimeout(resolve, 1200));
  const contactVisible = await evaluate(`(() => {
    const block = document.querySelector('.studio-contact-block');
    if (!block) return false;
    const heading = block.querySelector('h2');
    const links = [...block.querySelectorAll('a')];
    return Boolean(heading)
      && links.length >= 4
      && getComputedStyle(block).opacity === '1'
      && links.every(link => !link.closest('[inert]') && link.getBoundingClientRect().width > 0);
  })()`);
  expect("con movimiento reducido el cierre se ve sin animación", contactVisible);

  const agendaReachable = await evaluate(
    "!!document.querySelector('.studio-contact-block a[href=\"/agenda\"]')",
  );
  expect("con movimiento reducido la agenda sigue siendo accesible", agendaReachable);

  /* ── Sin errores en consola ────────────────────────────────────────────── */

  // Chrome headless no tiene GPU, así que las escenas 3D avisan que no pueden
  // crear el contexto. No es un fallo de la web: lo correcto es que aparezca el
  // respaldo visual, y eso es lo que se comprueba aquí.
  const webglNoise = /WebGL|THREE\.|GPU stall|Could not create a WebGL context/i;
  const relevant = consoleErrors.filter(
    message => !/favicon|Download the React DevTools|preload/i.test(message) && !webglNoise.test(message),
  );
  expect("no hay errores en la consola", relevant.length === 0, relevant.slice(0, 2).join(" | "));

  await goto(`${base}/`);
  await new Promise(resolve => setTimeout(resolve, 1500));
  const fallback = await evaluate(`(() => {
    const scene = document.querySelector('.scene-fallback');
    if (!scene) return false;
    // Sin WebGL la escena no se marca como lista y el respaldo queda visible.
    return !scene.classList.contains('is-ready') && getComputedStyle(scene).opacity !== '0';
  })()`);
  expect("sin WebGL queda el respaldo visual del hero", fallback);
} catch (error) {
  bad("la verificación en navegador se interrumpió", error.message);
} finally {
  try {
    await cdp.send("Target.closeTarget", { targetId });
  } catch {
    /* el navegador puede haberse cerrado */
  }
  socket.close();
  chrome.kill("SIGKILL");
  rmSync(profile, { recursive: true, force: true });
}

console.log(
  failures === 0
    ? `\n${checks} comprobaciones en navegador, todas en verde.`
    : `\n${checks} comprobaciones en navegador, ${failures} con problemas.`,
);
process.exit(failures === 0 ? 0 : 1);
