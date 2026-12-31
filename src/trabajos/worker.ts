import "../comandos/entorno";
import { cerrarBd } from "../datos/conexion";
import { informarFallo, latir } from "../modulos/incidentes";
import { evaluarAlertasTecnicas } from "../modulos/soporte";
import { ejecutarSiguiente, programarPeriodicos } from "../modulos/trabajos";
import { enContexto } from "../observabilidad/contexto";
import { registrar } from "../observabilidad/registro";

/** Proceso de automatización. Se pueden correr varios: cada trabajo lo toma uno solo. */
let activo = true;
for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => { activo = false; });
registrar("info", "worker.inicio");
let proxima = 0;
/** Cada tarea falla por separado: que no salga un aviso no puede impedir que se atienda la cola. */
const intentar = (operacion: string, fn: () => Promise<unknown>) => enContexto({ superficie: "worker", operacion, actorTipo: "sistema" }, async () => { try { return await fn(); } catch (e) { await informarFallo(e, { operacion }); } });
while (activo) {
  if (Date.now() >= proxima) {
    proxima = Date.now() + 60_000;
    await intentar("worker.latido", () => latir("worker"));
    await intentar("worker.programar", () => programarPeriodicos());
    await intentar("worker.supervisar", () => evaluarAlertasTecnicas());
  }
  if (await intentar("worker.tomar", () => ejecutarSiguiente())) continue;
  await new Promise((r) => setTimeout(r, 3000));
}
await intentar("worker.latido", () => latir("worker", {}, true));
await cerrarBd();
registrar("info", "worker.fin");
