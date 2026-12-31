import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { NOMBRE_PLANTILLA, PREFIJO_ROLES } from "./comun";
try { process.loadEnvFile(); } catch { /* variables ya definidas */ }

// Una base por arnés, copiada de la plantilla. Ninguna prueba alcanza la base de desarrollo ni servicios externos.
const url = new URL(process.env.DATABASE_URL_PRUEBAS!), base = url.pathname.slice(1), propia = `${base}_${process.env.VITEST_POOL_ID ?? "1"}`;
url.pathname = "/postgres";
const m = new pg.Client({ connectionString: url.href });
await m.connect();
await m.query(`drop database if exists ${pg.escapeIdentifier(propia)} with (force)`);
await m.query(`create database ${pg.escapeIdentifier(propia)} template ${pg.escapeIdentifier(NOMBRE_PLANTILLA(base))}`);
await m.end();
url.pathname = `/${propia}`;
process.env.DATABASE_URL = url.href;
process.env.ROLES_BD_PREFIJO = PREFIJO_ROLES;
process.env.ALMACEN = "disco";
process.env.ALMACEN_DIRECTORIO = mkdtempSync(path.join(tmpdir(), "soren-pruebas-"));
process.env.VERIFICAR_CONTRATOS = "1";
process.env.REGISTRO_NIVEL ??= "nada";
process.env.AMBIENTE = "pruebas";
process.env.CLAVE_SEGUNDO_FACTOR = "5e".repeat(32);
delete process.env.AVISOS_WEBHOOK;
