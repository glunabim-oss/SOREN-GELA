import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { alcance, revisarTodo, sensibles } from "./revisar";

/** Ejecuta todos los controles a la vez y deja auditoria/informe.md con la versión exacta revisada. Termina con error si algo falla. */
const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" }).trim();
const correr = (nombre: string, cmd: string, args: string[]) => new Promise<{ nombre: string; bien: boolean; salida: string; ms: number }>((ok) => { const i = Date.now(); execFile(cmd, args, { maxBuffer: 32e6 }, (e, a, b) => ok({ nombre, bien: !e, salida: `${a}${b}`.trim(), ms: Date.now() - i })); });
const resultados = await Promise.all([
  correr("Tipos (tsc)", "npx", ["tsc", "--noEmit"]), correr("Análisis estático (ESLint con tipos)", "npx", ["eslint", "."]), correr("Documentos y OpenAPI al día", "npx", ["tsx", "scripts/auditoria/documentos.ts", "--comprobar"]),
  correr("Migraciones (drizzle-kit check)", "npx", ["drizzle-kit", "check"]), correr("Vulnerabilidades en producción (npm audit)", "npm", ["audit", "--omit=dev", "--audit-level=moderate"]),
]);
const hallazgos = revisarTodo(), sucio = git("status", "--porcelain"), base = process.env.AUDITORIA_BASE, limpiar = (x: string) => x.replaceAll("|", "\\|");
const informe = [`# Auditoría automática del código`, "", `- **Commit:** ${git("rev-parse", "HEAD")}${sucio ? " **más cambios sin confirmar**, por lo que no identifica una versión publicable" : ""}`, `- **Fecha:** ${new Date().toISOString()}`, `- **Node:** ${process.version}`, `- **Alcance:** ${alcance.archivos} archivos, ${alcance.fuentes} de código, ${alcance.operaciones} operaciones con contrato`, "",
  "Estos controles revisan reglas escritas. No equivalen a una revisión de arquitectura ni a una prueba de intrusión, y por eso no hay una nota global.", "", "## Controles", "", "| Control | Resultado | Tiempo |", "|---|---|---|",
  ...resultados.map((r) => `| ${r.nombre} | ${r.bien ? "Pasa" : "Falla"} | ${(r.ms / 1000).toFixed(1)} s |`), `| Arquitectura, secretos, licencias y migraciones | ${hallazgos.length ? `${hallazgos.length} hallazgos` : "Sin hallazgos"} | |`, "",
  ...(hallazgos.length ? ["## Hallazgos", "", "| Prioridad | Control | Dónde | Evidencia | Impacto | Se cierra cuando |", "|---|---|---|---|---|---|", ...hallazgos.map((h) => `| ${[h.prioridad, h.control, h.donde, h.evidencia, h.impacto, h.cierre].map(limpiar).join(" | ")} |`), ""] : []),
  ...(base ? ["## Cambios que piden revisión de una persona", "", ...sensibles(base).map(([k, x]) => `- **${k}:** ${x.map((f) => `\`${f}\``).join(", ")}`), ""] : []),
  ...resultados.filter((r) => !r.bien).flatMap((r) => [`## Detalle: ${r.nombre}`, "", "```", r.salida.slice(-6000), "```", ""])].join("\n");
mkdirSync("auditoria", { recursive: true }); writeFileSync("auditoria/informe.md", informe);
console.log(informe);
if (hallazgos.some((h) => h.prioridad !== "baja") || resultados.some((r) => !r.bien)) process.exit(1);
