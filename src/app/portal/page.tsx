import Link from "next/link";
import { proyectosPublicados } from "@/modulos/portal";
import { Encabezado, Momento, Tabla, Vacio } from "@/ui/base";
import { visitanteActual } from "@/web/sesion";
export default async function Inicio() {
  const v = await visitanteActual();
  if (!v) return <Vacio titulo="Necesitas un enlace de acceso">Abre el enlace que te envió tu contacto. Si venció o no lo tienes, pídele uno nuevo.</Vacio>;
  const lista = await proyectosPublicados(v);
  return <><Encabezado titulo="Tus proyectos" descripcion={`Información publicada por ${v.organizacion}.`} /><Tabla filas={lista.map((x) => ({ ...x, id: x.proyecto_id }))} vacio={<Vacio titulo="Todavía no hay publicaciones">Cuando el equipo publique un avance, lo verás aquí.</Vacio>} columnas={[{ t: "Proyecto", v: (x) => <Link className="titulo" href={`/portal/proyectos/${x.id}`}>{x.contenido.proyecto.nombre}<span className="tenue"> · {x.contenido.proyecto.codigo}</span></Link> }, { t: "Estado", v: (x) => x.contenido.estado }, { t: "Última actualización", v: (x) => <Momento v={x.publicado_en} /> }]} /></>;
}
