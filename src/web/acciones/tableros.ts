"use server";
import { comentar as comentarRegistro } from "@/modulos/elementos";
import * as t from "@/modulos/tableros";
import { campos, ejecutar, texto } from "../ejecutar";

/* Los argumentos llegan del navegador: se convierten a su tipo aquí y cada caso de uso los valida. */
const plano = (x: unknown): Record<string, string> => Object.fromEntries(Object.entries((x ?? {}) as object).filter(([, v]) => typeof v === "string"));
const valorDe = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export const editarCelda = async (tablero: string, id: string, columna: string, valor: string | null, extra?: Record<string, string>) => ejecutar((a) => t.editarCelda(a, String(tablero), String(id), String(columna), valorDe(valor), plano(extra)));
export const editarCeldaCon = async (tablero: string, id: string, columna: string, valor: string | null, f: FormData) => ejecutar((a) => t.editarCelda(a, String(tablero), String(id), String(columna), valorDe(valor), campos(f) as Record<string, string>));
const lote = (tablero: string, ids: string[], columna: string, valor: string | null, extra: Record<string, string>) => ejecutar(async (a) => {
  const r = await t.editarVarias(a, String(tablero), Array.isArray(ids) ? ids.map(String) : [], String(columna), valorDe(valor), extra);
  const hechas = r.hechas === 1 ? "1 fila actualizada" : `${r.hechas} filas actualizadas`;
  return r.motivos.length ? `${hechas}. Las demás no cambiaron: ${r.motivos.join(" ")}` : `${hechas}.`;
});
export const editarVarias = async (tablero: string, ids: string[], columna: string, valor: string | null) => lote(tablero, ids, columna, valor, {});
export const editarVariasCon = async (tablero: string, ids: string[], columna: string, valor: string | null, f: FormData) => lote(tablero, ids, columna, valor, campos(f) as Record<string, string>);
export const agregarFila = async (tablero: string, nombre: string, destino: t.Destino) => ejecutar(async (a) => { await t.agregarFila(a, String(tablero), String(nombre), { ...plano(destino), licitacion: destino?.licitacion === true }); });
export const comentar = async (tipo: string, id: string, f: FormData) => ejecutar(async (a) => { await comentarRegistro(a, String(tipo), String(id), texto(f, "texto")); });
