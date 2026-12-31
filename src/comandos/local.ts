import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

/**
 * Abre SOREN completo en un computador, sin instalar nada: es lo que ejecuta INICIAR_SOREN.cmd.
 * Todo queda en la carpeta de la persona y solo responde a su propio equipo. No es la forma de instalarlo en un servidor.
 */
const PROGRAMA = dirname(dirname(fileURLToPath(import.meta.url))), WINDOWS = process.platform === "win32";
const CASA = process.env.SOREN_CASA || join(process.env.LOCALAPPDATA || join(homedir(), ".local", "share"), "GELA", "SOREN");
const DATOS = join(CASA, "datos"), BASE = join(DATOS, "base"), REGISTROS = join(DATOS, "registros");
const AJUSTES = join(DATOS, "ajustes.json"), ABIERTO = join(DATOS, "abierto.json");
/** Únicas direcciones que usa. */
const PUERTOS = Array.from({ length: 20 }, (_, i) => 3000 + i);
const { version } = JSON.parse(readFileSync(join(PROGRAMA, "package.json"), "utf8")) as { version: string };
interface Ajustes { clave: string; claveSegundoFactor: string; preparada: boolean; portal: string | null }

const di = (texto = "") => console.log(texto ? `  ${texto}` : "");
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
class Falla extends Error {}
const cola = (nombre: string) => { try { return readFileSync(join(REGISTROS, nombre), "utf8").trim().split("\n").slice(-12).join("\n"); } catch { return ""; } };

function guardar(ruta: string, valor: unknown) { writeFileSync(`${ruta}.nuevo`, JSON.stringify(valor), { mode: 0o600 }); renameSync(`${ruta}.nuevo`, ruta); }
const libre = (puerto: number) => new Promise<number | null>((resuelve) => {
  const s = createServer().once("error", () => resuelve(null)).listen(puerto, "127.0.0.1", () => { const d = s.address(); s.close(() => resuelve(d && typeof d === "object" ? d.port : null)); });
});
async function puertoWeb() {
  for (const p of PUERTOS) if (await libre(p)) return p;
  throw new Falla("No hay una dirección libre para SOREN. Cierra otros programas y vuelve a intentarlo.");
}
const local = (puerto: number) => `http://localhost:${puerto}`;
const responde = async (puerto: number) => { try { return (await fetch(`${local(puerto)}/api/salud`, { signal: AbortSignal.timeout(4000) })).ok; } catch { return false; } };
function navegar(url: string) {
  if (process.env.SOREN_SIN_NAVEGADOR) return;
  spawn(WINDOWS ? "rundll32" : "xdg-open", WINDOWS ? ["url.dll,FileProtocolHandler", url] : [url], { detached: true, stdio: "ignore" }).on("error", () => undefined).unref();
}

/** Ejecuta y espera. La salida va a un archivo: en Windows la base hereda la salida y no la suelta. */
function ejecutar(programa: string, argumentos: string[], registro: string, env: NodeJS.ProcessEnv = process.env) {
  const salida = openSync(join(REGISTROS, registro), "w");
  try { return spawnSync(programa, argumentos, { stdio: ["ignore", salida, salida], env, windowsHide: true }).status; } finally { closeSync(salida); }
}
const motor = (nombre: string) => join(PROGRAMA, "postgres", "bin", WINDOWS ? `${nombre}.exe` : nombre);
const pgctl = (...a: string[]) => ejecutar(motor("pg_ctl"), ["-D", BASE, ...a], "motor.log");

function crearMotor(clave: string) {
  if (existsSync(join(BASE, "PG_VERSION"))) return;
  // Sin codificación aquí: con UTF8 falla en Windows si la carpeta tiene tildes o eñes. La de SOREN sí es UTF8 (ver `vaciar`).
  // Se arma aparte y se mueve al final: si se interrumpe, la próxima vez parte de cero.
  const aparte = `${BASE}.nueva`, secreto = join(DATOS, "clave.tmp");
  rmSync(aparte, { recursive: true, force: true }); writeFileSync(secreto, clave, { mode: 0o600 });
  try {
    const r = ejecutar(motor("initdb"), ["-D", aparte, "-U", "soren", "-A", "scram-sha-256", `--pwfile=${secreto}`, "-E", "SQL_ASCII", "--locale=C"], "crear-base.log");
    if (r === 0xC0000135) throw new Falla("A este Windows le falta un componente de Microsoft. Instálalo desde https://aka.ms/vs/17/release/vc_redist.x64.exe y vuelve a abrir SOREN.");
    if (r !== 0) throw new Falla(`No se pudo crear la base de datos.\n${cola("crear-base.log")}`);
  } finally { rmSync(secreto, { force: true }); }
  renameSync(aparte, BASE);
}
async function abrirMotor() {
  if (pgctl("status") === 0) pgctl("stop", "-m", "fast", "-w", "-t", "30"); // Quedó abierta al cerrar la ventana de golpe.
  const puerto = (await libre(0))!;
  if (pgctl("-l", join(REGISTROS, "base.log"), "-w", "-t", "60", "-o", `-p ${puerto} -c listen_addresses=127.0.0.1${WINDOWS ? "" : " -c unix_socket_directories=''"}`, "start") !== 0) throw new Falla(`La base de datos no abrió.\n${cola("base.log")}`);
  return puerto;
}
async function vaciar(url: string) {
  const c = new pg.Client({ connectionString: url.replace(/\/soren$/, "/postgres") }); await c.connect();
  try { await c.query("drop database if exists soren with (force)"); await c.query("create database soren template template0 encoding 'UTF8' locale_provider icu icu_locale 'es-CL' lc_collate 'C' lc_ctype 'C'"); } finally { await c.end(); }
}

async function abrir() {
  mkdirSync(REGISTROS, { recursive: true });
  try {
    // El archivo solo elige entre las direcciones propias: nunca lleva a otra.
    const guardado = (JSON.parse(readFileSync(ABIERTO, "utf8")) as { puerto: number }).puerto, puerto = PUERTOS.find((p) => p === guardado);
    if (puerto && await responde(puerto)) { di("SOREN ya estaba abierto. Lo muestro en el navegador."); navegar(local(puerto)); return; }
  } catch { /* No estaba abierto. */ }

  const ajustes: Ajustes = existsSync(AJUSTES) ? JSON.parse(readFileSync(AJUSTES, "utf8")) as Ajustes : { clave: randomBytes(24).toString("hex"), claveSegundoFactor: randomBytes(32).toString("hex"), preparada: false, portal: null };
  if (!existsSync(AJUSTES)) {
    if (existsSync(BASE)) throw new Falla(`Falta ${AJUSTES}, que tiene la clave de la base de datos. No se cambió nada.`);
    guardar(AJUSTES, ajustes);
  }
  di(ajustes.preparada ? "Abriendo SOREN…" : "Preparando SOREN por primera vez. Tarda cerca de un minuto…");
  crearMotor(ajustes.clave);

  const procesos: ChildProcess[] = []; let cerrando = false;
  const cerrar = async (codigo: number) => {
    if (cerrando) return; cerrando = true;
    // Primero los procesos y al final la base, para que alcancen a guardar lo suyo.
    const terminan = procesos.filter((p) => p.exitCode === null && p.signalCode === null).map((p) => new Promise((r) => { p.once("exit", r); p.kill(); }));
    await Promise.race([Promise.all(terminan), pausa(5000)]);
    pgctl("stop", "-m", "fast", "-w", "-t", "30"); rmSync(ABIERTO, { force: true });
    process.exit(codigo);
  };
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) if (s !== "SIGBREAK" || WINDOWS) process.on(s, () => void cerrar(0));

  try {
    const url = `postgres://soren:${ajustes.clave}@127.0.0.1:${await abrirMotor()}/soren`, puerto = await puertoWeb(), direccion = local(puerto);
    const { NODE_ENV: _, ...limpio } = process.env;
    const env: NodeJS.ProcessEnv = { ...limpio, NODE_ENV: "development", AMBIENTE: "desarrollo", SUPERFICIE: "ambas", REGISTRO_NIVEL: "aviso", DATABASE_URL: url, URL_GESTION: direccion, URL_PORTAL: direccion, PORT: String(puerto), HOSTNAME: "127.0.0.1",
      CLAVE_SEGUNDO_FACTOR: ajustes.claveSegundoFactor, ALMACEN: "disco", ALMACEN_DIRECTORIO: join(DATOS, "almacen"), MIGRACIONES: join(PROGRAMA, "migraciones"), SOREN_IDENTIDAD: join(PROGRAMA, "identidad.json") };
    const paso = (nombre: string) => { if (ejecutar(process.execPath, [join(PROGRAMA, "dist", `${nombre}.mjs`)], `${nombre}.log`, env) !== 0) throw new Falla(`No se pudo completar «${nombre}».\n${cola(`${nombre}.log`)}`); };
    // Solo se vacía una base que nunca terminó de prepararse: nadie alcanzó a usarla.
    if (!ajustes.preparada) await vaciar(url);
    paso("migrar");
    if (!ajustes.preparada) {
      paso("demo");
      ajustes.portal = /Portal del cliente: https?:\/\/[^/]+(\S+)/.exec(cola("demo.log"))?.[1] ?? null; ajustes.preparada = true;
      guardar(AJUSTES, ajustes); rmSync(join(REGISTROS, "demo.log"), { force: true });
    }
    for (const [nombre, archivo] of [["soren", "server.js"], ["tareas", join("dist", "worker.mjs")]] as const) {
      const salida = openSync(join(REGISTROS, `${nombre}.log`), "w");
      const p = spawn(process.execPath, [join(PROGRAMA, archivo)], { cwd: PROGRAMA, env: { ...env, NODE_ENV: "production" }, stdio: ["ignore", salida, salida], windowsHide: true });
      closeSync(salida); procesos.push(p);
      p.on("exit", () => { if (cerrando) return; di(); di(`SOREN se detuvo (${nombre}). Copia esto y envíaselo a Claude:`); console.log(cola(`${nombre}.log`)); void cerrar(1); });
    }
    for (let i = 0; !await responde(puerto); i++) { if (i > 90) throw new Falla(`SOREN no respondió.\n${cola("soren.log")}`); await pausa(500); }
    guardar(ABIERTO, { puerto });
    // Los programas de versiones anteriores ya no se usan. Los datos están en otra carpeta y no se tocan.
    const versiones = join(CASA, "programa");
    if (dirname(PROGRAMA) === versiones) for (const v of readdirSync(versiones)) if (join(versiones, v) !== PROGRAMA) try { rmSync(join(versiones, v), { recursive: true, force: true }); } catch { /* En uso: quedará para la próxima. */ }

    di(); di(`SOREN ${version} está abierto en  ${direccion}`); di();
    di("Correo:  administrador@demo.test"); di("Clave:   demostracion-soren"); di();
    di("Otros perfiles, con la misma clave: direccion, comercial, finanzas, operaciones y colaborador (@demo.test)");
    if (ajustes.portal) di(`Portal del cliente:  ${direccion}${ajustes.portal}`);
    di(); di("Los datos son de demostración. Lo que cambies se guarda solo en este computador."); di("Deja esta ventana abierta mientras lo uses. Para cerrar SOREN, ciérrala."); di();
    navegar(direccion);
  } catch (e) { console.error(`\n${e instanceof Falla ? e.message : String((e as Error).stack ?? e)}`); await cerrar(1); }
}
await abrir().catch((e: unknown) => { console.error(`\n${e instanceof Falla ? e.message : String((e as Error).stack ?? e)}`); process.exit(1); });
