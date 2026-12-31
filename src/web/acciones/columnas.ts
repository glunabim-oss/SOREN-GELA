"use server";
import * as c from "@/modulos/columnas";
import { ejecutar, lista, marcado, texto } from "../ejecutar";

const datos = (f: FormData) => ({ titulo: texto(f, "titulo"), tipo: texto(f, "tipo"), sufijo: texto(f, "sufijo"), suma: marcado(f, "suma"), opciones: f.has("opciones") ? lista(f, "opciones").filter((o) => o.id || o.t?.trim()) : [] });
export const crearColumna = async (registro: string, f: FormData) => ejecutar(async (a) => { await c.crearColumna(a, String(registro), datos(f)); return "Columna agregada."; });
export const editarColumna = async (id: string, f: FormData) => ejecutar(async (a) => { await c.actualizarColumna(a, String(id), datos(f)); return "Columna actualizada."; });
export const moverColumna = async (id: string, derecha: boolean) => ejecutar((a) => c.moverColumna(a, String(id), derecha === true));
export const archivarColumna = async (id: string, archivar: boolean) => ejecutar(async (a) => { await c.archivarColumna(a, String(id), archivar === true); return archivar ? "Columna archivada. Sus datos se conservan: puedes devolverla desde «Columnas»." : "Columna devuelta al tablero."; });
