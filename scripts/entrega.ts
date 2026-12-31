/**
 * Versión y entrega. Node lo ejecuta directamente, sin instalar nada, salvo «preparar» y «comprobar», que usan semver.
 *   preparar <parche|menor|mayor> "Novedad" ["Otra"] [--ventana "Motivo"]   deja la versión y sus novedades en este cambio
 *   comprobar <base>                                                       exige que el cambio las declare
 *   decidir                                                                en main: ¿este commit se publica?
 *   manifiesto                                                             escribe el manifiesto de una imagen ya publicada
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Novedad } from "../src/dominio/entregas";

export const RUTA_NOVEDADES = "src/novedades.json";
const MIGRACIONES = "src/datos/migraciones", NIVEL = { parche: "patch", menor: "minor", mayor: "major" } as const;
/** Lo que no llega a la imagen ni al servidor. Cambiar solo esto no produce una versión. */
const NO_PUBLICABLE = /^(docs\/|pruebas\/|\.github\/|scripts\/(auditoria\/|entrega\.ts$|publicar\.sh$)|[^/]+\.md$|\.gitignore$|eslint\.config|vitest\.config|drizzle\.config|compose\.dev\.yml$|\.env\.example$)/;
export const publicable = (ruta: string) => !NO_PUBLICABLE.test(ruta);

const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const enBase = <T>(base: string, ruta: string): T | null => { try { return JSON.parse(git("show", `${base}:${ruta}`)) as T; } catch { return null; } };
const leer = <T>(ruta: string) => JSON.parse(readFileSync(ruta, "utf8")) as T;
const actual = () => leer<{ version: string }>("package.json").version;
export const incompatible = (sql: string) => /^--\s*incompatible:\s*\S/m.test(sql);

export interface Cambio { rutas: string[]; version: string; anterior: string | null; bloqueo: string; novedades: Novedad[]; novedadesAnteriores: Novedad[]; incompatibles: string[] }
/** Reglas de una entrega. Devuelve qué falta; vacío si está bien. */
export async function revisarCambio(c: Cambio): Promise<string[]> {
  const semver = (await import("semver")).default, p: string[] = [], n = c.novedades[0], publica = c.rutas.some(publicable);
  if (c.bloqueo !== c.version) p.push(`package-lock.json dice ${c.bloqueo} y package.json ${c.version}.`);
  if (JSON.stringify(c.novedades.slice(-c.novedadesAnteriores.length || c.novedades.length)) !== JSON.stringify(c.novedadesAnteriores) && c.novedadesAnteriores.length) p.push("Cambiaron las novedades de una versión ya entregada.");
  if (!publica) return c.anterior && c.anterior !== c.version ? [...p, "El cambio no llega al servidor: no debe subir la versión."] : p;
  if (c.anterior && !semver.gt(c.version, c.anterior)) return [...p, `Este cambio llega al servidor y conserva la versión ${c.version}. Ejecuta: npm run entrega -- preparar parche|menor|mayor "Qué cambia para las personas"`];
  if (n?.version !== c.version || !n.novedades.length) p.push(`Faltan las novedades de la versión ${c.version}.`);
  if (c.anterior && n && semver.inc(c.anterior, NIVEL[n.tipo]) !== c.version) p.push(`Un cambio de tipo ${n.tipo} sobre ${c.anterior} da ${semver.inc(c.anterior, NIVEL[n.tipo])}, no ${c.version}.`);
  if (c.anterior && c.novedades.length !== c.novedadesAnteriores.length + 1) p.push("Cada cambio agrega exactamente una versión.");
  if (c.incompatibles.length && !n?.ventana) p.push(`${c.incompatibles.join(", ")} impide volver a la versión anterior: declara --ventana con el motivo.`);
  return p;
}
function cambioDesde(base: string): Cambio {
  const rutas = git("diff", "--name-only", `${base}...HEAD`).split("\n").filter(Boolean), nuevas = git("diff", "--name-only", "--diff-filter=A", `${base}...HEAD`, "--", MIGRACIONES).split("\n").filter((r) => r.endsWith(".sql")), comun = git("merge-base", base, "HEAD");
  return { rutas, version: actual(), anterior: enBase<{ version: string }>(comun, "package.json")?.version ?? null, bloqueo: leer<{ version: string }>("package-lock.json").version, novedades: leer(RUTA_NOVEDADES), novedadesAnteriores: enBase(comun, RUTA_NOVEDADES) ?? [], incompatibles: nuevas.filter((r) => incompatible(readFileSync(r, "utf8"))) };
}

export interface Manifiesto { formato: 1; version: string; revision: string; imagen: string; digest: string; construida: string; tipo: string; novedades: string[]; ventanas: { version: string; motivo: string }[]; esquema: { ultima: string; migraciones: number; incompatibles: string[] } }
export function manifiesto(x: { revision: string; imagen: string; digest: string; construida: string }): Manifiesto {
  if (!/^[0-9a-f]{40}$/.test(x.revision) || !/^sha256:[0-9a-f]{64}$/.test(x.digest) || Number.isNaN(Date.parse(x.construida)) || !x.imagen) throw new Error("Faltan datos de la imagen publicada.");
  const todas = leer<Novedad[]>(RUTA_NOVEDADES), n = todas[0]!, sql = readdirSync(MIGRACIONES).filter((f) => f.endsWith(".sql")).sort();
  if (n.version !== actual()) throw new Error("Las novedades no corresponden a la versión.");
  return { formato: 1, version: n.version, ...x, tipo: n.tipo, novedades: n.novedades, ventanas: todas.filter((v) => v.ventana).map((v) => ({ version: v.version, motivo: v.ventana! })),
    esquema: { ultima: sql.at(-1)!.replace(".sql", ""), migraciones: sql.length, incompatibles: sql.filter((f) => incompatible(readFileSync(`${MIGRACIONES}/${f}`, "utf8"))) } };
}

/** Una versión se publica una sola vez. Repetir la misma ejecución la retoma; otro contenido con el mismo número se rechaza. */
export function decidir(x: { version: string; revision: string; etiquetada: string | null; rutas: string[] }): { publicar: boolean; motivo: string } {
  if (!x.etiquetada) return { publicar: true, motivo: `${x.version} es nueva` };
  if (x.etiquetada === x.revision) return { publicar: true, motivo: `${x.version} ya apunta a este commit: se completa si faltó algo` };
  if (x.rutas.some(publicable)) throw new Error(`La versión ${x.version} ya se publicó con otro contenido (${x.etiquetada.slice(0, 8)}). Sube la versión.`);
  return { publicar: false, motivo: `Nada que publicar desde ${x.version}` };
}

async function principal([orden, ...args]: string[]) {
  if (orden === "preparar") {
    const v = args.indexOf("--ventana"), ventana = v >= 0 ? args[v + 1] : undefined, [tipo, ...novedades] = v >= 0 ? args.slice(0, v) : args;
    if (!tipo || !(tipo in NIVEL) || !novedades.length || (v >= 0 && !ventana)) throw new Error('Uso: npm run entrega -- preparar <parche|menor|mayor> "Novedad" ["Otra"] [--ventana "Motivo"]');
    const semver = (await import("semver")).default, base = (() => { try { return git("merge-base", "origin/main", "HEAD"); } catch { throw new Error("No se encontró origin/main: ejecuta git fetch origin main."); } })();
    const anterior = enBase<{ version: string }>(base, "package.json")?.version, previas = enBase<Novedad[]>(base, RUTA_NOVEDADES) ?? [];
    // Siempre desde main: repetirlo en el mismo cambio corrige la versión en vez de volver a subirla.
    const version = anterior ? semver.inc(anterior, NIVEL[tipo as keyof typeof NIVEL])! : actual();
    execFileSync("npm", ["version", version, "--no-git-tag-version", "--allow-same-version"], { stdio: "ignore" });
    writeFileSync(RUTA_NOVEDADES, `${JSON.stringify([{ version, tipo, novedades, ...(ventana && { ventana }) }, ...previas], null, 2)}\n`);
    execFileSync("npm", ["run", "-s", "docs:generar"], { stdio: "inherit" });
    console.log(`Versión ${version}. Revisa ${RUTA_NOVEDADES} e inclúyelo en el cambio.`);
  } else if (orden === "comprobar") {
    const c = cambioDesde(args[0] ?? "origin/main"), p = await revisarCambio(c);
    if (p.length) throw new Error(p.join("\n"));
    console.log(c.rutas.some(publicable) ? `Entrega ${c.version}${c.anterior ? ` desde ${c.anterior}` : ", la primera"}.` : "Cambio sin entrega: no llega al servidor.");
  } else if (orden === "decidir") {
    const version = actual(), etiqueta = (() => { try { return git("rev-parse", `refs/tags/v${version}^{commit}`); } catch { return null; } })();
    const d = decidir({ version, revision: git("rev-parse", "HEAD"), etiquetada: etiqueta, rutas: etiqueta ? git("diff", "--name-only", etiqueta, "HEAD").split("\n").filter(Boolean) : [] });
    console.error(d.motivo); console.log(`publicar=${d.publicar}\nversion=${version}`);
  } else if (orden === "manifiesto") {
    const { REVISION = "", IMAGEN = "", DIGEST = "", CONSTRUIDA = "" } = process.env;
    console.log(JSON.stringify(manifiesto({ revision: REVISION, imagen: IMAGEN, digest: DIGEST, construida: CONSTRUIDA }), null, 2));
  } else throw new Error("Órdenes: preparar, comprobar, decidir, manifiesto");
}
if (import.meta.filename === process.argv[1]) principal(process.argv.slice(2)).catch((e: Error) => { console.error(e.message); process.exit(1); });
