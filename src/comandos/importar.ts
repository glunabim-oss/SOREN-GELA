import "./entorno";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cerrarBd, bd } from "../datos/conexion";
import * as t from "../datos/esquema";
import { importar, informeConciliacion } from "../modulos/migracion";
import type { Actor } from "../modulos/nucleo";

/** Carga archivos a revisión y muestra el informe de conflictos. No crea proyectos. */
const archivos = process.argv.slice(2);
const orgs = await bd().select().from(t.organizaciones);
if (!archivos.length || orgs.length !== 1) { console.error(orgs.length === 1 ? "Uso: importar archivo.csv [otro.csv]" : "Se espera exactamente una organización en la base."); process.exit(1); }
const actor: Actor = { tipo: "sistema", id: null, nombre: "Importador", organizacionId: orgs[0]!.id, permisos: new Set(["configuracion.administrar"]) };
for (const a of archivos) { const r = await importar(actor, path.basename(a), await readFile(a, "utf8")); console.log(`${path.basename(a)}: ${r.registros} registros en revisión, ${r.excluidas} filas excluidas`); }
const inf = await informeConciliacion(actor);
console.log(`\nCódigos con conflicto: ${inf.totales.conConflicto}`);
for (const g of inf.grupos.filter((x) => x.conflictos.length)) { console.log(`\n${g.codigo ?? "(sin código)"}: ${g.conflictos.join("; ")}`); for (const r of g.registros) console.log(`  - ${r.codigo ?? ""} ${r.nombre} [${r.estado_origen ?? "sin estado"}] tablero ${r.tablero_id}${r.elemento_id ? ` elemento ${r.elemento_id}` : ""}`); }
await cerrarBd();
