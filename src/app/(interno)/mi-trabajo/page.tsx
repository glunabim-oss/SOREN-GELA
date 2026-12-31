import Link from "next/link";
import { redirect } from "next/navigation";
import { listarAlertas, listarPropuestas } from "@/modulos/direccion";
import { puede } from "@/modulos/nucleo";
import { Encabezado, uno, type Params } from "@/ui/base";
import { EnPanel, PanelTarea } from "@/ui/paneles";
import { tableroTareas } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Mi trabajo" };
export default async function MiTrabajo({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion(), p = await searchParams;
  // Quien solo da soporte no tiene tareas ni proyectos.
  if (!puede(actor, "proyectos.leer")) redirect("/soporte");
  const [datos, alertas, propuestas] = await Promise.all([tableroTareas(actor, "mias", { q: uno(p, "q") }), listarAlertas(actor, 30), puede(actor, "direccion.aprobar") ? listarPropuestas(actor, { estado: "pendiente" }) : null]);
  return <><Encabezado titulo="Mi trabajo" descripcion={`${actor.nombre.split(" ")[0]}, estas son tus tareas abiertas en todos los proyectos.`} />
    {(alertas.length > 0 || !!propuestas?.total) && <ul className="tb-alertas">{!!propuestas?.total && <li><Link href="/direccion/aprobaciones">{propuestas.total === 1 ? "1 propuesta espera" : `${propuestas.total} propuestas esperan`} aprobación</Link></li>}{alertas.slice(0, 4).map((x) => <li key={x.id} data-g={x.gravedad}><Link href={x.enlace}>{x.mensaje}</Link></li>)}{alertas.length > 4 && <li className="tenue">y {alertas.length - 4 === 1 ? "1 alerta" : `${alertas.length - 4} alertas`} más</li>}</ul>}
    <Tablero datos={datos} /><EnPanel id={uno(p, "elemento")} de={(id) => <PanelTarea actor={actor} id={id} />} /></>;
}
