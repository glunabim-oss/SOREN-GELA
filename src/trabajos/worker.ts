import "../comandos/entorno";
import { cerrarBd } from "../datos/conexion";
import { ejecutarSiguiente, programarPeriodicos } from "../modulos/trabajos";

/** Proceso de automatización. Se pueden correr varios: cada trabajo lo toma uno solo. */
let activo = true;
for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => { activo = false; });
console.log("[worker] en marcha");
let proximaProgramacion = 0;
while (activo) {
  try {
    if (Date.now() >= proximaProgramacion) { await programarPeriodicos(); proximaProgramacion = Date.now() + 60_000; }
    if (await ejecutarSiguiente()) continue;
  } catch (e) { console.error("[worker]", e instanceof Error ? e.message : e); }
  await new Promise((r) => setTimeout(r, 3000));
}
await cerrarBd();
console.log("[worker] detenido");
