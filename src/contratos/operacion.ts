import type { Actor } from "@/modulos/nucleo";
import { clasificar } from "@/observabilidad/clasificar";
import { anotarOrigen, contexto, enContexto } from "@/observabilidad/contexto";
import { medir } from "@/observabilidad/metricas";
import { registrar } from "@/observabilidad/registro";
import type { CodigoError } from "@/dominio/errores";
import { CONTRATOS, type NombreOperacion } from "./index";

const verificar = process.env.VERIFICAR_CONTRATOS === "1";
/** Errores ya comprobados contra el contrato de la operación interior que los lanzó. */
const comprobados = new WeakSet<object>();
const esActor = (x: unknown): x is Actor => typeof x === "object" && x !== null && "permisos" in x && "organizacionId" in x;

/**
 * Envuelve un caso de uso con su contrato: identifica la operación en la auditoría, los registros y las métricas.
 * No cambia su resultado ni sus errores. En los arneses, además, exige que ambos correspondan a lo declarado.
 */
export function operacion<A extends unknown[], R>(nombre: NombreOperacion, fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return (...args) => {
    const actor = esActor(args[0]) ? args[0] : undefined, padre = contexto();
    return enContexto({ operacion: nombre, ...(actor && { organizacionId: actor.organizacionId, actorTipo: actor.tipo, actorId: actor.id }) }, async () => {
      const inicio = performance.now(), hechos = contexto()!.hechos;
      let codigo: CodigoError | undefined, dependencia: string | undefined, tecnico = false;
      try {
        const r = await fn(...args);
        if (verificar) for (const x of hechos.acciones) if (!CONTRATOS[nombre].auditoria.includes(x)) throw new Error(`Contrato: ${nombre} registró "${x}" sin declararlo.`);
        return r;
      } catch (e) {
        anotarOrigen(e, nombre);
        ({ codigo, dependencia, tecnico } = clasificar(e));
        if (verificar && !tecnico && !comprobados.has(e as object)) {
          if (!CONTRATOS[nombre].errores.includes(codigo)) throw new Error(`Contrato: ${nombre} respondió "${codigo}" sin declararlo.`, { cause: e });
          comprobados.add(e as object);
        }
        throw e;
      } finally {
        const ms = Math.round(performance.now() - inicio), resultado = codigo ? (tecnico ? "fallo" : "rechazado") : "correcto";
        medir("soren_operacion_ms", { operacion: nombre, resultado }, ms);
        registrar(tecnico ? "error" : codigo ? "aviso" : "info", "operacion", { resultado, codigo, dependencia, ms, dentroDe: padre?.operacion, acciones: hechos.acciones, registros: hechos.registros, proyectos: [...hechos.proyectos] });
        // Lo que hizo una operación interior también lo hizo quien la llamó.
        if (padre?.operacion) { padre.hechos.registros.push(...hechos.registros); for (const p of hechos.proyectos) padre.hechos.proyectos.add(p); }
      }
    });
  };
}
