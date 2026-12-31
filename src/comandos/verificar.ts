import "./entorno";
import { sql } from "drizzle-orm";
import { bd, conBase, crearConexion } from "../datos/conexion";
import { comprobarConsistencia } from "../modulos/consistencia";

/** Comprueba una base restaurada sin modificarla. Uso: verificar <base>, en el mismo servidor que DATABASE_URL. */
const [base] = process.argv.slice(2), url = new URL(process.env.DATABASE_URL_MIGRACIONES || process.env.DATABASE_URL || "");
if (!base || !/^[a-z_][a-z0-9_]*$/.test(base)) { console.error("Uso: verificar <base>"); process.exit(1); }
url.pathname = `/${base}`;
const c = crearConexion(url.href, 2), problemas: string[] = [];
try {
  await conBase(c.db, async () => {
    const [n] = (await bd().execute(sql`select (select count(*)::int from proyectos) as proyectos, (select count(*)::int from cuotas) as cuotas, (select count(*)::int from cobros) as cobros, (select count(*)::int from documento_versiones) as archivos, (select count(*)::int from auditoria) as eventos,
      (select max(creado_en) from auditoria)::text as ultimo_movimiento, (select count(*)::int from drizzle.__drizzle_migrations) as migraciones, (select count(*)::int from pg_trigger where not tgisinternal) as protecciones`)).rows as Record<string, unknown>[];
    for (const [k, v] of Object.entries(n!)) console.log(`${k.replaceAll("_", " ")}: ${v ?? "ninguno"}`);
    if (!Number(n!.migraciones)) problemas.push("No tiene historial de migraciones.");
    if (!Number(n!.protecciones)) problemas.push("Faltan los disparadores que protegen los registros financieros y la auditoría.");
    if (!Number(n!.eventos)) problemas.push("No tiene auditoría: la copia puede estar vacía.");
    // Una diferencia de negocio no invalida la copia si ya existía en el origen, pero debe revisarse.
    for (const x of (await comprobarConsistencia()).filter((r) => r.casos)) console.log(`Aviso para ${x.area}: ${x.titulo} (${x.casos})`);
  });
} catch (e) { problemas.push(`No se pudo leer: ${(e as Error).message.split("\n")[0]}`); }
finally { await c.pool.end(); }
console.log(problemas.length ? problemas.join("\n") : "La base restaurada es legible y conserva sus protecciones.");
process.exitCode = problemas.length ? 1 : 0;
