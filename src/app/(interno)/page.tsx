import { redirect } from "next/navigation";
import { hoy, ZONA } from "@/dominio/fechas";
import { puede } from "@/modulos/nucleo";
import { edificio } from "@/modulos/panorama";
import { uno, type Params } from "@/ui/base";
import { Inicio as Entrada } from "@/ui/escena/inicio";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Inicio" };
const saludo = () => { const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: ZONA }).format(new Date())); return h < 12 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches"; };
const enPalabras = (d: string) => { const t = new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)).replace(",", ""); return t[0]!.toUpperCase() + t.slice(1); };
export default async function Inicio({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion(), p = await searchParams;
  // Quien solo da soporte no tiene tareas ni proyectos.
  if (!puede(actor, "proyectos.leer")) redirect("/soporte");
  // Las direcciones guardadas de cuando el inicio era la lista de tareas siguen sirviendo.
  const antes = ["v", "elemento", "q"].flatMap((k) => { const x = uno(p, k); return x ? [[k, x]] : []; });
  if (antes.length) redirect(`/mi-trabajo?${new URLSearchParams(antes)}`);
  return <Entrada datos={await edificio(actor)} fecha={enPalabras(hoy())} saludo={`${saludo()}, ${actor.nombre.split(" ")[0]}`} />;
}
