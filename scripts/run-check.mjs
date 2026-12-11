/**
 * Ejecuta una comprobación escrita en TypeScript sin instalar nada.
 *
 * El proyecto no tiene runner de pruebas y el registro de npm no está
 * disponible, así que se compila con el `tsc` local a un directorio temporal y
 * se ejecuta con Node. Uso: node scripts/run-check.mjs scripts/check-agenda.ts
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const entry = process.argv[2];
if (!entry) {
  console.error("uso: node scripts/run-check.mjs <archivo.ts>");
  process.exit(2);
}

const outDir = path.join(".tmp", "check");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const tsc = path.join("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
const compile = spawnSync(
  tsc,
  [
    entry,
    "--outDir",
    outDir,
    "--module",
    "commonjs",
    "--moduleResolution",
    "node",
    "--target",
    "es2022",
    "--skipLibCheck",
    "--esModuleInterop",
    "--strict",
  ],
  { stdio: "inherit" },
);

if (compile.error) {
  console.error(compile.error.message);
  process.exit(1);
}
if (compile.status !== 0) process.exit(compile.status ?? 1);

// El paquete declara "type": "module"; CommonJS necesita su propio marcador.
writeFileSync(path.join(outDir, "package.json"), '{"type":"commonjs"}');

const compiled = path.join(outDir, path.relative(".", entry).replace(/\.tsx?$/, ".js"));
const run = spawnSync(process.execPath, [compiled], { stdio: "inherit" });
process.exit(run.status ?? 1);
