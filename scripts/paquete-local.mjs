// Arma el ZIP para abrir SOREN en un computador con doble clic. Requiere `npm run build`.
// Uso: node scripts/paquete-local.mjs [windows|linux] [carpeta de salida]
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { opciones } from "./empaquetar.mjs";

const sistema = process.argv[2] ?? "windows", salida = resolve(process.argv[3] ?? "paquete"), windows = sistema === "windows";
// Versiones y huellas fijas: si lo descargado no es exactamente esto, no se arma. Linux solo se usa para probar el iniciador.
const NODE = "22.24.0", PG = "16.16.0-beta.19";
const FUENTES = JSON.parse(readFileSync(new URL("../local/fuentes.json", import.meta.url), "utf8"));
const obra = mkdtempSync(join(tmpdir(), "soren-local-")), p = join(obra, "programa"), corre = (x, a, cwd = obra) => execFileSync(x, a, { cwd, stdio: ["ignore", "inherit", "inherit"] });
async function bajar(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const datos = Buffer.from(await r.arrayBuffer()), huella = createHash("sha256").update(datos).digest("hex"), nombre = basename(url);
  if (FUENTES[nombre] !== huella) throw new Error(`${nombre} no coincide con la huella registrada: ${huella}`);
  const ruta = join(obra, nombre); writeFileSync(ruta, datos); return ruta;
}
try {
  if (!existsSync(".next/standalone/server.js")) throw new Error("Falta compilar: npm run build");
  // La compilación copia el .env de quien compila: no se incluye. Los enlaces se resuelven, porque Windows no deja crearlos.
  cpSync(".next/standalone", p, { recursive: true, dereference: true, filter: (r) => !/^\.env/.test(basename(r)) });
  cpSync(".next/static", join(p, ".next/static"), { recursive: true });
  cpSync("src/datos/migraciones", join(p, "migraciones"), { recursive: true });
  cpSync("package.json", join(p, "package.json"));
  await build({ ...opciones, entryPoints: { local: "src/comandos/local.ts", demo: "src/comandos/demo.ts", migrar: "src/comandos/migrar.ts", worker: "src/trabajos/worker.ts" }, outdir: join(p, "dist") });

  const { version } = JSON.parse(readFileSync("package.json", "utf8")), revision = process.env.SOREN_REVISION ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  writeFileSync(join(p, "identidad.json"), JSON.stringify({ version, revision, construida: new Date().toISOString() }));

  if (windows) cpSync(await bajar(`https://nodejs.org/dist/v${NODE}/win-x64/node.exe`), join(p, "node.exe"));
  cpSync(await bajar(`https://raw.githubusercontent.com/nodejs/node/v${NODE}/LICENSE`), join(p, "LICENCIA-NODE.txt"));
  const pg = `${sistema}-x64`; corre("tar", ["xzf", await bajar(`https://registry.npmjs.org/@embedded-postgres/${pg}/-/${pg}-${PG}.tgz`)]);
  // Fuera lo que solo sirve para compilar extensiones, traducir mensajes o abrir otras herramientas.
  cpSync(join(obra, "package/native"), join(p, "postgres"), { recursive: true, dereference: true, filter: (r) => !/[\\/]share[\\/]locale$|\.lib$|[\\/]wx[^\\/]*\.dll$|testplug/.test(r) });
  if (!windows) for (const l of JSON.parse(readFileSync(join(obra, "package/native/pg-symlinks.json"), "utf8"))) { const a = join(p, l.target.replace(/^native/, "postgres")), de = join(p, l.source.replace(/^native/, "postgres")); if (!existsSync(a)) cpSync(de, a); }
  writeFileSync(join(p, "LICENCIA-POSTGRESQL.txt"), readFileSync("local/LICENCIA-POSTGRESQL.txt"));

  const carpeta = `SOREN-${version}-${sistema}`, c = join(obra, carpeta); mkdirSync(c);
  corre("tar", ["czf", join(c, "soren.tar.gz"), "-C", p, "."]);
  const crlf = (t) => t.replace(/\r?\n/g, "\r\n");
  writeFileSync(join(c, "version.txt"), `${version}-${revision.slice(0, 8)}\r\n`);
  if (windows) for (const f of ["INICIAR_SOREN.cmd", "LEEME.txt"]) writeFileSync(join(c, f), (f.endsWith(".txt") ? "\uFEFF" : "") + crlf(readFileSync(join("local", f), "utf8")));
  mkdirSync(salida, { recursive: true }); const zip = join(salida, `${carpeta}.zip`); rmSync(zip, { force: true });
  corre("zip", ["-q", "-r", "-0", zip, carpeta]);
  console.log(`${zip}\n${(statSync(zip).size / 1e6).toFixed(1)} MB`);
} finally { rmSync(obra, { recursive: true, force: true }); }
