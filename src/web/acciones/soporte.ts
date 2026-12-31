"use server";
import { atenderIncidente as atender } from "@/modulos/soporte";
import { campos, ejecutar } from "../ejecutar";
export const atenderIncidente = async (id: string, f: FormData) => ejecutar(async (a) => { await atender(a, id, campos(f)); return "Incidente atendido. Si el fallo se repite, se abrirá uno nuevo."; });
