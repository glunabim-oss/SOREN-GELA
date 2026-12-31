import Link from "next/link";
import { redirect } from "next/navigation";
import { ZONA } from "@/dominio/fechas";
import { puede } from "@/modulos/nucleo";
import { edificio } from "@/modulos/panorama";
import { uno, type Params } from "@/ui/base";
import { Edificio } from "@/ui/edificio/edificio";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Inicio" };
const saludo = () => { const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: ZONA }).format(new Date())); return h < 12 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches"; };
export default async function Inicio({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion(), p = await searchParams;
  // Quien solo da soporte no tiene tareas ni proyectos.
  if (!puede(actor, "proyectos.leer")) redirect("/soporte");
  // Las direcciones guardadas de cuando el inicio era la lista de tareas siguen sirviendo.
  const antes = ["v", "elemento", "q"].flatMap((k) => { const x = uno(p, k); return x ? [[k, x]] : []; });
  if (antes.length) redirect(`/mi-trabajo?${new URLSearchParams(antes)}`);
  const d = await edificio(actor), { abiertas, atrasadas } = d.tareas;
  return <Edificio datos={d} saludo={<><h1>{saludo()}, {actor.nombre.split(" ")[0]}</h1><p><Link href="/mi-trabajo">{abiertas ? `Tienes ${abiertas} ${abiertas === 1 ? "tarea abierta" : "tareas abiertas"}` : "No tienes tareas abiertas"}</Link>{atrasadas > 0 && <span className="peligro">{atrasadas === 1 ? "1 atrasada" : `${atrasadas} atrasadas`}</span>}</p></>} />;
}
