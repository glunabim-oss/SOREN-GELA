import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
try { process.loadEnvFile(); } catch { /* variables ya definidas */ }
process.env.DATABASE_URL = process.env.DATABASE_URL_PRUEBAS;
process.env.ALMACEN = "disco";
process.env.ALMACEN_DIRECTORIO = mkdtempSync(path.join(tmpdir(), "soren-pruebas-"));
