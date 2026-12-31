import type { FasePlantilla } from "@/datos/esquema";
import { puede } from "@/modulos/nucleo";
import { listarPlantillas } from "@/modulos/operaciones";
import { Encabezado, Vacio } from "@/ui/base";
import { Campo, Dialogo, Formulario } from "@/ui/cliente";
import { publicarPlantilla } from "@/web/acciones/operaciones";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Plantillas" };
const aTexto = (c: FasePlantilla[]) => c.map((f) => [`# ${f.nombre}`, ...f.tareas.flatMap((t) => [`- ${t.titulo}${t.dias || t.entregable ? ` | ${t.dias ?? 0}` : ""}${t.entregable ? " | entregable" : ""}`, ...(t.subtareas ?? []).map((s) => `  - ${s}`)])].join("\n")).join("\n\n");
export default async function Plantillas() {
  const { actor } = await exigirSesion("proyectos.leer");
  const lista = await listarPlantillas(actor), edita = puede(actor, "proyectos.editar");
  const Editor = ({ p }: { p?: (typeof lista)[number] }) => <Formulario accion={publicarPlantilla} enviar={p ? "Publicar versión nueva" : "Crear plantilla"} limpiar={false}>{p ? <input type="hidden" name="nombre" value={p.nombre} /> : <Campo nombre="nombre" etiqueta="Nombre" />}<Campo nombre="descripcion" etiqueta="Descripción" valor={p?.descripcion} /><Campo nombre="contenido" etiqueta="Fases y tareas" tipo="textarea" valor={p ? aTexto(p.contenido) : "# Análisis inicial\n- Levantamiento de antecedentes | 5\n  - Visita a terreno\n- Memoria de cálculo | 10 | entregable"} ayuda="Una fase por línea con #. Una tarea con guion, sus días y, si corresponde, «entregable», separados por |. Las subtareas llevan dos espacios antes del guion." /><Campo nombre="notas" etiqueta="Qué cambia en esta versión" /></Formulario>;
  const vistas = new Set<string>();
  return <><Encabezado titulo="Plantillas de ingeniería y BIM" descripcion="Cada proyecto queda ligado a la versión con que nació. Publicar una versión nueva no altera los proyectos existentes.">{edita && <Dialogo boton="Nueva plantilla" clase="boton principal"><Editor /></Dialogo>}</Encabezado>
    {!lista.length && <Vacio titulo="Sin plantillas">Crea una para que cada proyecto adjudicado parta con sus fases y tareas.</Vacio>}
    {lista.map((p) => { const ultima = !vistas.has(p.id); vistas.add(p.id); return <article className="panel pila" key={p.version_id}><header className="encabezado"><div><h2>{p.nombre} <span className="tenue">v{p.version}</span></h2><p className="menor tenue">{ultima ? p.descripcion : "Versión anterior"}{p.notas && ` · ${p.notas}`}</p></div><div className="acciones"><span className="menor tenue">{p.proyectos === 1 ? "1 proyecto la usa" : `${p.proyectos} proyectos la usan`}</span>{edita && ultima && <Dialogo boton="Crear versión nueva" titulo={`${p.nombre}, versión ${p.version + 1}`}><Editor p={p} /></Dialogo>}</div></header>
      <details><summary>{p.contenido.length} fases y {p.contenido.reduce((n, f) => n + f.tareas.length, 0)} tareas</summary><div className="par" style={{ marginTop: 12 }}>{p.contenido.map((f, i) => <div key={i}><h3>{i + 1}. {f.nombre}</h3><ul className="menor tenue">{f.tareas.map((t, j) => <li key={j}>{t.titulo}{t.entregable && " (entregable)"}</li>)}</ul></div>)}</div></details></article>; })}</>;
}
