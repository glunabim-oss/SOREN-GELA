"use server";
import * as v from "@/modulos/vistas";
import { ejecutar, marcado, texto } from "../ejecutar";

const datos = (f: FormData) => ({ nombre: texto(f, "nombre"), equipo: marcado(f, "equipo") });
/** `ir` es el identificador de la vista nueva: la pantalla arma la dirección, que depende del tablero. */
export const crearVista = async (tablero: string, contenido: unknown, f: FormData) => ejecutar(async (a) => ({ mensaje: "Vista guardada.", ir: (await v.crearVista(a, String(tablero), datos(f), contenido)).id }));
export const editarVista = async (id: string, f: FormData) => ejecutar(async (a) => { await v.actualizarVista(a, String(id), datos(f)); return "Vista actualizada."; });
export const guardarVista = async (id: string, version: number, contenido: unknown) => ejecutar(async (a) => { await v.guardarVista(a, String(id), Number(version), contenido); return "Vista guardada."; });
export const eliminarVista = async (id: string) => ejecutar(async (a) => { await v.eliminarVista(a, String(id)); return "Vista eliminada."; });
