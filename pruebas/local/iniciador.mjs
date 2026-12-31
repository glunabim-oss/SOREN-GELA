// Abre el paquete como lo haría una persona: carpeta con espacios y tildes, cierres bruscos y versión nueva encima.
// Uso: node pruebas/local/iniciador.mjs <carpeta extraída del ZIP> <carpeta de trabajo>
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [paquete, trabajo] = process.argv.slice(2).map((x) => resolve(x)), WINDOWS = process.platform === "win32", casa = join(trabajo, "José Ñandú (GELA)");
mkdirSync(casa, { recursive: true });
const env = { ...process.env, SOREN_CASA: casa, SOREN_SIN_NAVEGADOR: "1" }, edicion = readFileSync(join(paquete, "version.txt"), "utf8").trim(), programa = join(casa, "programa", edicion);
if (!WINDOWS && !existsSync(programa)) { mkdirSync(programa, { recursive: true }); assert.equal(spawnSync("tar", ["-xf", join(paquete, "soren.tar.gz"), "-C", programa]).status, 0); }
const vivos = new Set();
function abrir() {
  const p = WINDOWS ? spawn("cmd.exe", ["/d", "/c", "INICIAR_SOREN.cmd"], { cwd: paquete, env }) : spawn(process.execPath, [join(programa, "dist", "local.mjs")], { env, detached: true });
  const x = { p, texto: "", codigo: null, inicio: Date.now() }; vivos.add(x);
  for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", (d) => { x.texto += d; });
  p.on("exit", (c) => { x.codigo = c ?? -1; vivos.delete(x); });
  x.hasta = async (patron, segundos = 240) => {
    for (let i = 0; i < segundos * 5; i++) { if (patron.test(x.texto)) return; assert.equal(x.codigo, null, `terminó antes (${x.codigo}):\n${x.texto}`); await new Promise((r) => setTimeout(r, 200)); }
    assert.fail(`no apareció ${patron}:\n${x.texto}`);
  };
  x.fin = async (segundos = 60) => { for (let i = 0; i < segundos * 5 && x.codigo === null; i++) await new Promise((r) => setTimeout(r, 200)); assert.notEqual(x.codigo, null, `no terminó:\n${x.texto}`); return x.codigo; };
  // Como cerrar la ventana o apagar el equipo: ningún proceso alcanza a despedirse, salvo la base, que en Linux queda sola.
  x.matar = async () => { if (WINDOWS) spawnSync("taskkill", ["/pid", String(p.pid), "/t", "/f"]); else process.kill(-p.pid, "SIGKILL"); await x.fin(); await new Promise((r) => setTimeout(r, 1500)); };
  return x;
}
const url = (x) => /abierto en\s+(http:\S+)/.exec(x.texto)[1], portal = (x) => /Portal del cliente:\s+(http:\S+)/.exec(x.texto)[1];
const tarda = (x) => `${Math.round((Date.now() - x.inicio) / 1000)} s`, listo = (t) => console.log(`ok  ${t}`);

const { chromium } = await import(process.env.SOREN_PLAYWRIGHT ?? "playwright-core").then((m) => m.default ?? m);
const navegador = await chromium.launch(WINDOWS ? { channel: "msedge" } : {}), CLIENTE = "Cliente de prueba José";
/** Ingresa y recorre las áreas en un navegador. Con `crear`, además guarda un cliente nuevo. */
async function usar(base, { crear, foto } = {}) {
  const p = await navegador.newPage({ viewport: { width: 1440, height: 900 }, locale: "es-CL" }), errores = []; p.on("pageerror", (e) => errores.push(e.message));
  await p.goto(`${base}/ingresar`, { waitUntil: "networkidle" });
  await p.fill("[name=correo]", "administrador@demo.test"); await p.fill("[name=clave]", "demostracion-soren"); await p.click("form button:not([type=button])"); await p.waitForURL((u) => u.pathname === "/");
  for (const ruta of ["/", "/comercial", "/operaciones", "/finanzas", "/direccion"]) { const r = await p.goto(base + ruta, { waitUntil: "networkidle" }); assert.equal(r.status(), 200, ruta); if (foto) { await p.waitForTimeout(700); await p.screenshot({ path: join(trabajo, `pantalla${ruta.replace("/", "-")}.png`) }); } }
  if (crear) { await p.goto(`${base}/crear/cliente`, { waitUntil: "networkidle" }); await p.fill("[name=nombre]", CLIENTE); await p.locator("form:has([name=nombre]) button[type=submit], form:has([name=nombre]) button:not([type])").last().click(); await p.waitForURL((u) => !u.pathname.startsWith("/crear")); }
  await p.goto(`${base}/comercial/clientes`, { waitUntil: "networkidle" }); assert.ok(await p.getByText(CLIENTE).count(), "falta el cliente guardado");
  assert.deepEqual(errores, []); await p.close();
}

try {
  const a = abrir(); await a.hasta(/primera vez/); await new Promise((r) => setTimeout(r, 2500)); await a.matar(); listo("se interrumpe a mitad de la primera preparación");
  const b = abrir(); await b.hasta(/está abierto en/); listo(`vuelve a prepararse y abre en ${tarda(b)}`);
  await usar(url(b), { crear: true, foto: true }); listo("ingresa, muestra las cuatro áreas y guarda un cliente"); assert.equal((await fetch(portal(b))).status, 200); listo("abre el portal del cliente");
  const c = abrir(); assert.equal(await c.fin(), 0); assert.match(c.texto, /ya estaba abierto/); listo("abrirlo dos veces no crea otro");
  const ajustes = readFileSync(join(casa, "datos", "ajustes.json"), "utf8"), marca = join(casa, "datos", "almacen", "marca.txt"); mkdirSync(join(casa, "datos", "almacen"), { recursive: true }); writeFileSync(marca, "x");
  await b.matar(); await assert.rejects(fetch(url(b))); listo("se corta de golpe");
  mkdirSync(join(casa, "programa", "0.0.1-vieja"), { recursive: true });
  const d = abrir(); await d.hasta(/está abierto en/); listo(`abre otra vez en ${tarda(d)}`); assert.doesNotMatch(d.texto, /primera vez/);
  await usar(url(d)); assert.equal((await fetch(portal(d))).status, 200); assert.equal(readFileSync(join(casa, "datos", "ajustes.json"), "utf8"), ajustes); assert.ok(existsSync(marca)); listo("conserva los datos");
  assert.ok(!existsSync(join(casa, "programa", "0.0.1-vieja"))); listo("retira el programa anterior sin tocar los datos");
  if (!WINDOWS) { process.kill(d.p.pid, "SIGTERM"); assert.equal(await d.fin(), 0); assert.match(readFileSync(join(casa, "datos", "registros", "base.log"), "utf8"), /database system is shut down/); listo("al cerrarlo, la base se cierra bien"); }
  else await d.matar();
} finally {
  await navegador.close();
  for (const x of vivos) await x.matar();
  if (WINDOWS) spawnSync(join(programa, "postgres", "bin", "pg_ctl.exe"), ["-D", join(casa, "datos", "base"), "-m", "fast", "-w", "stop"], { stdio: "ignore" });
}
