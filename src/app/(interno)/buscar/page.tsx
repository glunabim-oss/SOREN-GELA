import Link from "next/link";
import { buscar } from "@/modulos/direccion";
import { Encabezado, Filtros, uno, Vacio, type Params } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Buscar" };
export default async function Buscar({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion();
  const p = await searchParams, q = uno(p, "q") ?? "";
  const r = await buscar(actor, q);
  return <><Encabezado titulo={q ? `Resultados para «${q}»` : "Buscar"} /><Filtros ruta="/buscar" params={p} busca="Código, nombre, cliente o tarea" />
    {r.length ? <ul className="lista">{r.map((x, i) => <li key={i}><Link href={x.enlace}>{x.titulo}</Link><span className="minimo">{x.tipo}{x.detalle && ` · ${x.detalle}`}</span></li>)}</ul> : <Vacio titulo={q.length < 2 ? "Escribe al menos dos letras" : "Sin resultados"}>{q.length >= 2 && "Prueba con el código del proyecto o parte del nombre. Solo se muestran registros a los que tienes acceso."}</Vacio>}</>;
}
