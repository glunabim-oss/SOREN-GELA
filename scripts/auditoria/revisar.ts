import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { getTableName, isTable } from "drizzle-orm";
import { CONTRATOS, MODULOS } from "../../src/contratos";
import * as esquema from "../../src/datos/esquema";
import { TABLAS } from "../../src/datos/roles";

/**
 * Controles estáticos de arquitectura, seguridad y migraciones. No sustituyen la revisión de una persona:
 * comprueban reglas escritas y señalan dónde se rompen.
 */
export interface Hallazgo { control: string; prioridad: "alta" | "media" | "baja"; donde: string; evidencia: string; impacto: string; cierre: string }
const leer = (r: string) => readFileSync(r, "utf8");
const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 32e6 }).trim();
const archivos = [...new Set(git("ls-files", "--cached", "--others", "--exclude-standard").split("\n"))].filter((r) => { try { return Boolean(leer(r)) || true; } catch { return false; } });
const fuentes = archivos.filter((r) => /^src\/.*\.tsx?$/.test(r));
const lineaDe = (s: string, i: number) => s.slice(0, i).split("\n").length;
const coincidencias = (r: string, re: RegExp) => { const s = leer(r); return [...s.matchAll(re)].map((m) => ({ m, donde: `${r}:${lineaDe(s, m.index)}` })); };

/* Quién puede importar a quién. Un `import type` no crea dependencia al ejecutar. */
const CAPAS: Record<string, string[]> = {
  dominio: [], base: [], observabilidad: ["dominio"], contratos: ["dominio", "observabilidad"], integraciones: ["dominio", "observabilidad"], datos: ["observabilidad", "dominio"],
  modulos: ["base", "contratos", "datos", "dominio", "integraciones", "observabilidad"], web: ["base", "contratos", "dominio", "modulos", "observabilidad"], ui: ["dominio", "modulos", "web"],
  app: ["base", "contratos", "dominio", "modulos", "observabilidad", "ui", "web"], trabajos: ["datos", "modulos", "observabilidad"], comandos: ["datos", "dominio", "modulos", "observabilidad"],
};
export function capas(rutas = fuentes): Hallazgo[] {
  return rutas.flatMap((r) => {
    const capa = r.split("/")[1]!; if (!CAPAS[capa]) return [];
    return coincidencias(r, /^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+"(?:@\/|(?:\.\.\/)+)([a-z]+)(?:\/[^"]*)?"/gm).filter(({ m }) => CAPAS[m[1]!] && m[1] !== capa && !CAPAS[capa]!.includes(m[1]!))
      .map(({ m, donde }) => ({ control: "capas", prioridad: "alta" as const, donde, evidencia: `${capa} importa ${m[1]}`, impacto: m[1] === "datos" ? "Consulta la base sin pasar por permisos ni auditoría." : "Rompe la dirección de dependencias.", cierre: "Usar un caso de uso o mover el código a su capa." }));
  });
}
export function modulos(): Hallazgo[] {
  const h: Hallazgo[] = [], grafo: Record<string, string[]> = {}, nombres = new Map(Object.entries(esquema).flatMap(([k, v]) => (isTable(v) ? [[k, getTableName(v).replace(/[A-Z]/g, (x) => `_${x.toLowerCase()}`)] as const] : [])));
  const dueno = new Map<string, string>();
  for (const [m, { ficha }] of Object.entries(MODULOS)) for (const t of ficha.tablas) {
    if (dueno.has(t)) h.push({ control: "tablas", prioridad: "alta", donde: `src/contratos (${m})`, evidencia: `${t} ya pertenece a ${dueno.get(t)}`, impacto: "Dos módulos responden por los mismos datos.", cierre: "Dejar un solo dueño." });
    dueno.set(t, m);
  }
  for (const t of nombres.values()) if (!dueno.has(t)) h.push({ control: "tablas", prioridad: "media", donde: "src/datos/esquema.ts", evidencia: `${t} no tiene módulo dueño`, impacto: "Nadie responde por su integridad.", cierre: "Declararla en la ficha de un módulo." });
  for (const f of readdirSync("src/modulos")) {
    const m = f.replace(".ts", ""), r = `src/modulos/${f}`, ficha = MODULOS[m as keyof typeof MODULOS]?.ficha;
    if (!ficha) { h.push({ control: "modulos", prioridad: "alta", donde: r, evidencia: "Sin ficha de contrato", impacto: "No hay límites declarados.", cierre: "Agregar la ficha en src/contratos." }); continue; }
    const usa: readonly string[] = ficha.usa, permitidas = new Set<string>([...ficha.tablas, ...Object.keys(ficha.escribeFuera ?? {})]);
    grafo[m] = [];
    for (const { m: x, donde } of coincidencias(r, /^import\s+(?!type\b)[^;]*?from\s+"\.\/([a-z]+)"/gm)) {
      grafo[m].push(x[1]!);
      if (!usa.includes(x[1]!)) h.push({ control: "modulos", prioridad: "alta", donde, evidencia: `${m} importa ${x[1]} sin declararlo`, impacto: "Dependencia que su contrato no reconoce.", cierre: "Declararla en la ficha, si corresponde, o quitarla." });
    }
    for (const u of usa) if (u !== "nucleo" && !coincidencias(r, new RegExp(`from\\s+"\\./${u}"`, "g")).length) h.push({ control: "modulos", prioridad: "baja", donde: r, evidencia: `${m} declara ${u} y no lo usa`, impacto: "La ficha describe algo que no existe.", cierre: "Quitarla de la ficha." });
    for (const { m: x, donde } of coincidencias(r, /\.(?:insert|update|delete)\(t\.(\w+)\)|(?:insert into|delete from|update)\s+([a-z_]+)(?=\s+(?:set|where|\(|select))/g)) {
      const t = x[1] ? nombres.get(x[1])! : x[2]!;
      if (t && !permitidas.has(t)) h.push({ control: "tablas", prioridad: "alta", donde, evidencia: `${m} escribe en ${t}, de ${dueno.get(t) ?? "nadie"}`, impacto: "Cambia datos ajenos sin un acuerdo escrito.", cierre: "Usar una operación del módulo dueño o declarar la escritura con su motivo." });
    }
    // Un caso de uso exportado que escribe y no está envuelto queda fuera de contratos, trazas y métricas.
    for (const { m: x, donde } of coincidencias(r, /^export (?:async function (\w+)|const (\w+) = async)([^\n]*(?<!;)\n[\s\S]*?^}|[^\n]*;$)/gm)) if (/\bauditar\(/.test(x[3]!)) h.push({ control: "contratos", prioridad: "media", donde, evidencia: `${m}.${x[1] ?? x[2]} audita un cambio sin contrato`, impacto: "No deja traza de operación ni se verifica su contrato.", cierre: "Envolverla con operacion() y declararla." });
  }
  const visto = new Set<string>(), camino: string[] = [];
  const seguir = (m: string) => { const i = camino.indexOf(m); if (i >= 0) { h.push({ control: "ciclos", prioridad: "alta", donde: "src/modulos", evidencia: [...camino.slice(i), m].join(" → "), impacto: "Los módulos no pueden cambiarse ni probarse por separado.", cierre: "Romper el ciclo." }); return; } if (visto.has(m)) return; camino.push(m); for (const x of grafo[m] ?? []) seguir(x); camino.pop(); visto.add(m); };
  Object.keys(grafo).forEach(seguir);
  for (const t of nombres.values()) if (!TABLAS[t]) h.push({ control: "privilegios", prioridad: "media", donde: "src/datos/roles.ts", evidencia: `${t} no figura en la matriz de privilegios`, impacto: "Fallaría en producción, donde cada proceso tiene su usuario.", cierre: "Declarar qué proceso la usa." });
  return h;
}
/** Las cuentas con dinero viven en el dominio y las aplican los casos de uso; la interfaz solo las muestra. */
export const finanzas = (): Hallazgo[] => fuentes.filter((r) => /^src\/(app|ui|web)\//.test(r)).flatMap((r) => coincidencias(r, /\b(repartirAcumulado|repartir|netoDeParcial|porcentajeDe|proporcion|redondear|ufAClp|clpAUf)\s*\(|\d_?0{3}n\s*[*/]|[*/]\s*\(?\d[\d_]*n\b/g).map(({ m, donde }) => ({ control: "finanzas", prioridad: "alta" as const, donde, evidencia: `Calcula importes en la interfaz: ${m[0].trim()}`, impacto: "Una regla financiera fuera del caso de uso puede divergir.", cierre: "Calcularlo en el módulo y mostrar el resultado." })));
/** Sin método declarado, un envío anterior a que cargue la página pone cada campo, claves incluidas, en la dirección. */
export const formularios = (rutas = fuentes): Hallazgo[] => rutas.filter((r) => /^src\/(app|ui)\//.test(r)).flatMap((r) => coincidencias(r, /<form\b[^>]*/g).filter(({ m }) => !/method="post"|action=\{/.test(m[0])).map(({ donde }) => ({ control: "formularios", prioridad: "alta" as const, donde, evidencia: "Formulario sin method=\"post\"", impacto: "Lo escrito, incluida una clave, puede quedar en la dirección, el historial y los registros.", cierre: "Declarar method=\"post\" o usar Formulario." })));
export const colores = (): Hallazgo[] => archivos.filter((r) => /^src\/(app|ui)\/.*\.(css|tsx?)$/.test(r) && !["src/app/tokens.css", "src/ui/colores.ts"].includes(r)).flatMap((r) => coincidencias(r, /(?<![\w&/])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b(?!-)|\brgba?\(\s*\d/gi).filter(({ m, donde }) => !(donde.startsWith("src/app/layout.tsx") && m[0] === "#f3f9fe")).map(({ m, donde }) => ({ control: "identidad", prioridad: "baja" as const, donde, evidencia: `Color literal ${m[0]}`, impacto: "La marca deja de cambiarse en un solo lugar.", cierre: "Usar un token de src/app/tokens.css." })));

const SECRETOS: [string, RegExp][] = [
  ["Clave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g], ["Clave de AWS", /\bAKIA[0-9A-Z]{16}\b/g], ["Token de GitHub", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g], ["Token de Slack", /\bxox[abprs]-[A-Za-z0-9-]{10,}/g], ["JWT", /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/g],
  ["Credencial de SOREN", /\bsoren_[0-9a-f]{12}_[\w-]{20,}/g], ["Webhook", /https:\/\/hooks\.[a-z.]+\/services\/\w+/g], ["Conexión con clave", /postgres(?:ql)?:\/\/[^\s:"'`$]+:(?!soren@|secreta@|clave-secreta@)[^\s@"'`$]+@/g], ["Variable con valor", /^\s*(?:[A-Z_]*(?:PASSWORD|SECRET|TOKEN|SECRET_ACCESS_KEY))=(?!\s*$)(?!["']?\$)[^\s#]{8,}/gm],
];
export const secretos = (): Hallazgo[] => archivos.filter((r) => !/(?:^package-lock\.json|\.woff2|\.png)$/.test(r)).flatMap((r) => SECRETOS.flatMap(([n, re]) => coincidencias(r, re).map(({ donde }) => ({ control: "secretos", prioridad: "alta" as const, donde, evidencia: `${n} (valor no mostrado)`, impacto: "Una credencial publicada debe darse por comprometida.", cierre: "Revocarla, quitarla y revisar el historial de git." }))));

const LICENCIAS = /^(MIT|ISC|0BSD|Apache-2\.0|BSD-[23]-Clause|CC-BY-4\.0|LGPL-3\.0-or-later|MPL-2\.0|BlueOak-1\.0\.0|CC0-1\.0|Python-2\.0)$/;
export function licencias(): Hallazgo[] {
  const p = JSON.parse(leer("package-lock.json")).packages as Record<string, { license?: string; dev?: boolean }>;
  return Object.entries(p).filter(([k, v]) => k && !(v.license ?? "").replace(/[()]/g, "").split(/ AND | OR /).every((l) => LICENCIAS.test(l))).map(([k, v]) => ({ control: "licencias", prioridad: v.dev ? "baja" as const : "media" as const, donde: k.replace(/.*node_modules\//, ""), evidencia: `Licencia ${v.license ?? "sin declarar"}`, impacto: "Puede imponer condiciones no revisadas.", cierre: "Revisarla y agregarla a la lista aceptada, o cambiar la dependencia." }));
}
const huella = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
export const RUTA_HUELLAS = "src/datos/migraciones/huellas.json";
export function huellasDeMigraciones() { return Object.fromEntries(readdirSync("src/datos/migraciones").filter((f) => f.endsWith(".sql")).sort().map((f) => [f, huella(leer(`src/datos/migraciones/${f}`))])); }
export function migraciones(actual = huellasDeMigraciones(), registradas = JSON.parse(leer(RUTA_HUELLAS)) as Record<string, string>): Hallazgo[] {
  const h: Hallazgo[] = [], diario = (JSON.parse(leer("src/datos/migraciones/meta/_journal.json")).entries as { tag: string }[]).map((e) => `${e.tag}.sql`);
  for (const f of new Set([...diario, ...Object.keys(actual)])) if (!diario.includes(f) || !actual[f]) h.push({ control: "migraciones", prioridad: "alta", donde: f, evidencia: "El archivo y el diario no coinciden", impacto: "Una base quedaría con otra estructura.", cierre: "Regenerar la migración." });
  for (const [f, x] of Object.entries(registradas)) if (actual[f] !== x) h.push({ control: "migraciones", prioridad: "alta", donde: f, evidencia: "Cambió después de registrarse", impacto: "Las bases que ya la aplicaron no recibirán el cambio.", cierre: "Reponerla y escribir una migración nueva." });
  for (const f of Object.keys(actual)) {
    if (!registradas[f]) h.push({ control: "migraciones", prioridad: "media", donde: f, evidencia: "Sin huella registrada", impacto: "No se detectaría si cambia más adelante.", cierre: "npm run db:registrar" });
    const s = leer(`src/datos/migraciones/${f}`), m = s.match(/\bdrop\s+(?:table|column)\b|\brename\s+(?:to|column)\b|\bset\s+data\s+type\b/i);
    if (m && !/^--\s*incompatible:/m.test(s)) h.push({ control: "migraciones", prioridad: "alta", donde: f, evidencia: `Contiene "${m[0]}"`, impacto: "La versión anterior de SOREN dejaría de funcionar y no se podría revertir solo la imagen.", cierre: "Hacerlo en dos versiones, o declarar «-- incompatible: motivo» y seguir el procedimiento con respaldo." });
  }
  return h;
}
export const texto = (): Hallazgo[] => archivos.filter((r) => /\.(tsx?|mjs|css|sh|ya?ml)$/.test(r)).flatMap((r) => coincidencias(r, /[ \t]+$|\r|^(?:<{7}|>{7}) /gm).slice(0, 1).map(({ donde }) => ({ control: "formato", prioridad: "baja" as const, donde, evidencia: "Espacios al final, retorno de carro o conflicto sin resolver", impacto: "Ensucia las comparaciones.", cierre: "Limpiar el archivo." })));

/** Archivos cuyo cambio pide revisión de una persona que conozca el negocio o la seguridad. */
export const SENSIBLES: Record<string, RegExp> = {
  Permisos: /^src\/(dominio\/(permisos|auditoria)|datos\/roles|modulos\/(nucleo|identidad)|proxy|web\/(sesion|api))\.ts$/, Finanzas: /^src\/(dominio\/dinero|modulos\/(finanzas|adjudicacion|consistencia))\.ts$/,
  "Portal del cliente": /^src\/(modulos\/portal\.ts|app\/portal\/)/, Migraciones: /^src\/datos\/migraciones\/.*\.sql$/, Despliegue: /^(despliegue\/|Dockerfile|\.github\/)/,
};
export function sensibles(base: string) {
  const cambiados = git("diff", "--name-only", `${base}...HEAD`).split("\n");
  return Object.entries(SENSIBLES).map(([k, re]) => [k, cambiados.filter((r) => re.test(r))] as const).filter(([, x]) => x.length);
}
export const CONTROLES = { capas, modulos, finanzas, formularios, colores, secretos, licencias, migraciones, texto };
export const revisarTodo = () => Object.values(CONTROLES).flatMap((f) => (f as () => Hallazgo[])());
export const alcance = { archivos: archivos.length, fuentes: fuentes.length, operaciones: Object.keys(CONTRATOS).length };
