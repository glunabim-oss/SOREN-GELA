import Link from "next/link";
import { redirect } from "next/navigation";
import { hoy } from "@/dominio/fechas";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { proyectosEnObra } from "@/modulos/operaciones";
import { Encabezado, uno, Vacio, type Params } from "@/ui/base";
import { Obra } from "@/ui/edificio/obra";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Operaciones" };
export default async function Operaciones({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer"), p = await searchParams;
  // Aquí estaba el Master: sus enlaces y vistas guardadas siguen abriendo la tabla.
  const antes = ["v", "elemento", "q", "estado", "atrasados"].flatMap((k) => { const x = uno(p, k); return x ? [[k, x]] : []; });
  if (antes.length) redirect(`/operaciones/proyectos?${new URLSearchParams(antes)}`);
  const proyectos = await proyectosEnObra(actor), edita = puede(actor, "proyectos.editar");
  if (!proyectos.length) return <div className="contenido"><Encabezado titulo="Operaciones" descripcion="Cada edificio es un proyecto; cada piso, una fase."><Link className="boton" href="/operaciones/proyectos">Ver como tabla</Link><Link className="boton" href="/operaciones/plantillas">Plantillas</Link></Encabezado><Vacio titulo="El terreno está libre">Un proyecto nace al adjudicar un presupuesto aprobado, o al conciliar un registro importado.</Vacio></div>;
  return <Obra proyectos={proyectos} hoy={hoy()} edita={edita} personas={edita ? (await listarPersonas(actor)).map((x) => ({ id: x.id, nombre: x.nombre })) : []} elegido={uno(p, "proyecto")} filtro={uno(p, "filtro")} nace={!!uno(p, "nace")} />;
}
