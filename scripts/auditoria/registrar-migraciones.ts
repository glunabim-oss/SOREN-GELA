import { readFileSync, writeFileSync } from "node:fs";
import { huellasDeMigraciones, RUTA_HUELLAS } from "./revisar";
/** Registra las migraciones nuevas. Se niega si cambió una ya registrada: esa puede estar aplicada en una base real. */
const antes = (() => { try { return JSON.parse(readFileSync(RUTA_HUELLAS, "utf8")) as Record<string, string>; } catch { return {}; } })(), ahora = huellasDeMigraciones();
const cambiadas = Object.keys(antes).filter((f) => antes[f] !== ahora[f]);
if (cambiadas.length) { console.error(`Cambió una migración ya registrada: ${cambiadas.join(", ")}. Escribe una nueva.`); process.exit(1); }
writeFileSync(RUTA_HUELLAS, `${JSON.stringify(ahora, null, 2)}\n`);
console.log(`${Object.keys(ahora).length} migraciones registradas`);
