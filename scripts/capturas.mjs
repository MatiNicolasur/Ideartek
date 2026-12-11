/**
 * Capturas de pantalla para revisar el resultado a ojo.
 *
 * Uso: node scripts/capturas.mjs [http://127.0.0.1:5173]
 */
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const outDir = path.join(".tmp", "capturas");
const profile = path.join(".tmp", `chrome-capturas-${process.pid}`);
const port = 9600 + (process.pid % 200);

// Perfil único por corrida: un Chrome que quedó vivo no bloquea la siguiente.
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
} catch {
  /* un proceso anterior todavía lo tiene abierto */
}

mkdirSync(outDir, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--no-sandbox",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--window-size=1440,900",
    "about:blank",
  ],
  { stdio: "ignore" },
);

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
  throw new Error("Chrome no abrió el puerto de depuración");
}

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
      }, 60000);
    });
  }
}

const socket = new WebSocket(await debuggerUrl());
await new Promise(resolve => socket.addEventListener("open", resolve, { once: true }));
const cdp = new Session(socket);
const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
await cdp.send("Page.enable", {}, sessionId);
await cdp.send("Runtime.enable", {}, sessionId);

async function evaluate(expression) {
  const result = await cdp.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sessionId,
  );
  return result.result.value;
}

async function shot(name, options = {}) {
  if (options.width) {
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width: options.width, height: options.height ?? 844, deviceScaleFactor: 2, mobile: true },
      sessionId,
    );
  } else {
    await cdp.send("Emulation.clearDeviceMetricsOverride", {}, sessionId);
  }
  if (options.scrollTo) {
    await evaluate(`document.querySelector(${JSON.stringify(options.scrollTo)})?.scrollIntoView({block:'start'})`);
    await new Promise(resolve => setTimeout(resolve, options.settle ?? 1400));
  }
  const result = await cdp.send(
    "Page.captureScreenshot",
    { format: "png", captureBeyondViewport: Boolean(options.full) },
    sessionId,
  );
  writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(result.data, "base64"));
  console.log(`  → ${outDir}/${name}.png`);
}

async function goto(url, settle = 2200) {
  await cdp.send("Page.navigate", { url }, sessionId);
  await new Promise(resolve => setTimeout(resolve, settle));
}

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

console.log(`Capturas contra ${base}`);

// 1. El cierre de la landing, en escritorio y en móvil.
await goto(`${base}/`);
await evaluate("document.querySelector('#contacto')?.scrollIntoView({block:'start'})");
await new Promise(resolve => setTimeout(resolve, 2200));
await shot("01-landing-contacto");

await shot("02-landing-contacto-movil", { width: 390, height: 844 });
await cdp.send("Emulation.clearDeviceMetricsOverride", {}, sessionId);

// 2. La agenda con horarios reales.
await goto(`${base}/agenda`);
await shot("03-agenda-horarios");

await evaluate("document.querySelector('#cotizacion')?.scrollIntoView({block:'start'})");
await new Promise(resolve => setTimeout(resolve, 900));
await shot("04-agenda-cotizacion");

// 3. El recorrido completo hasta la confirmación.
await evaluate("window.scrollTo(0,0)");
await evaluate("document.querySelector('.agenda-time').click()");
const stamp = Date.now().toString(36);
await evaluate(fill('[data-field="name"]', "Ana Pérez"));
await evaluate(fill('[data-field="email"]', `captura-${stamp}@ejemplo.cl`));
await evaluate(fill('[data-field="company"]', "Estudio Norte"));
await evaluate(fill('[data-field="message"]', "Queremos rehacer la web para captar más consultas."));
await evaluate("document.querySelector('input[name=\"investmentStage\"][value=\"activo\"]').click()");
await evaluate("document.querySelector('.agenda-consent input').click()");
await evaluate("document.querySelector('.agenda-submit button[type=submit]').click()");
for (let attempt = 0; attempt < 60; attempt += 1) {
  if (await evaluate("!!document.querySelector('#reunion-confirmada')")) break;
  await new Promise(resolve => setTimeout(resolve, 400));
}
await new Promise(resolve => setTimeout(resolve, 900));
await shot("05-agenda-confirmada");

await evaluate("document.querySelector('#cotizacion').scrollIntoView({block:'start'})");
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
for (let attempt = 0; attempt < 60; attempt += 1) {
  const text = await evaluate("document.querySelector('#cotizacion')?.textContent ?? ''");
  if (/COTIZACIÓN ENVIADA|Todavía no corresponde/.test(text)) break;
  await new Promise(resolve => setTimeout(resolve, 400));
}
await new Promise(resolve => setTimeout(resolve, 900));
await shot("06-agenda-cotizacion-emitida");

await cdp.send("Target.closeTarget", { targetId });
socket.close();
chrome.kill("SIGKILL");
rmSync(profile, { recursive: true, force: true });
console.log("Listo.");
