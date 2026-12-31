import Link from "next/link";
import { puede } from "@/modulos/nucleo";
import { referenciasDe } from "@/modulos/migracion";
import { fichaProyecto } from "@/modulos/operaciones";
import { Seccion } from "@/ui/base";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Cliente y alcance" };
export default async function Alcance({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params;
  const p = await oNoEncontrado(fichaProyecto(actor, id)), refs = await referenciasDe(actor, id), com = puede(actor, "comercial.leer");
  return <div className="columnas"><Seccion titulo="Alcance contratado">{p.alcance ? <p className="pre">{p.alcance}</p> : <p className="tenue">Sin alcance registrado. Agrégalo con el botón Editar.</p>}</Seccion>
    <Seccion titulo="Origen"><dl className="datos"><dt>Cliente</dt><dd>{com ? <Link href={`/comercial/clientes/${p.clienteId}`}>{p.clienteNombre}</Link> : p.clienteNombre}</dd><dt>Oportunidad</dt><dd>{p.oportunidadId ? (com ? <Link href={`/comercial/oportunidades/${p.oportunidadId}`}>{p.oportunidad}</Link> : p.oportunidad) : "Sin origen comercial en SOREN"}</dd>{com && <><dt>Presupuesto aprobado</dt><dd>{p.version ? `Versión ${p.version}` : "No disponible"}</dd></>}<dt>Plantilla</dt><dd>{p.plantilla ?? "Sin plantilla"}</dd><dt>Referencias en Monday</dt><dd>{refs.length ? refs.map((r) => <div key={r.id}>{r.url?.startsWith("https://") ? <a href={r.url} target="_blank" rel="noreferrer">Tablero {r.tableroId}</a> : `Tablero ${r.tableroId}`}{r.elementoId && `, elemento ${r.elementoId}`}</div>) : "Ninguna"}</dd></dl></Seccion></div>;
}
