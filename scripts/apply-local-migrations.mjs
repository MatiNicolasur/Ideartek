/**
 * Aplica las migraciones de `drizzle/` a la base D1 local de Miniflare.
 *
 * En producción la plataforma aplica el SQL generado; en desarrollo la base se
 * crea vacía la primera vez que el binding se usa, así que hay que cargarla a
 * mano. Uso: node scripts/apply-local-migrations.mjs
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const d1Dir = path.join(".wrangler", "state", "v3", "d1", "miniflare-D1DatabaseObject");
const files = readdirSync(d1Dir).filter(name => name.endsWith(".sqlite") && !name.startsWith("metadata"));
if (files.length !== 1) {
  console.error(
    `Se esperaba exactamente una base D1 local y hay ${files.length}. Arranca el servidor de desarrollo una vez para que se cree.`,
  );
  process.exit(1);
}

const database = new DatabaseSync(path.join(d1Dir, files[0]));

// `--reset` borra el esquema local para volver a aplicar todo desde cero. Solo
// toca la base de desarrollo: nunca se ejecuta contra producción.
if (process.argv.includes("--reset")) {
  database.exec("PRAGMA foreign_keys = OFF");
  const existing = database
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf%'")
    .all();
  for (const { name } of existing) database.exec(`DROP TABLE IF EXISTS "${name}"`);
  console.log(`  --  esquema local borrado (${existing.length} tablas)`);
}

const migrations = readdirSync("drizzle")
  .filter(name => name.endsWith(".sql"))
  .sort();

if (migrations.length === 0) {
  console.error("No hay migraciones en drizzle/. Ejecuta `npm run db:generate`.");
  process.exit(1);
}

database.exec("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT)");
const applied = new Set(
  database.prepare("SELECT name FROM _migrations").all().map(row => row.name),
);

for (const name of migrations) {
  if (applied.has(name)) {
    console.log(`  --  ${name} (ya aplicada)`);
    continue;
  }
  const sql = readFileSync(path.join("drizzle", name), "utf8");
  const statements = sql
    .split("--> statement-breakpoint")
    .map(statement => statement.trim())
    .filter(Boolean);
  for (const statement of statements) database.exec(statement);
  database.prepare("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)").run(name, new Date().toISOString());
  console.log(`  ok  ${name} · ${statements.length} sentencias`);
}

const tables = database
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf%'")
  .all()
  .map(row => row.name);
console.log(`\nTablas en la base local: ${tables.join(", ")}`);
database.close();
