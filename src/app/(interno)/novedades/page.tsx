import { type Novedad, TIPOS_ENTREGA } from "@/dominio/entregas";
import novedades from "@/novedades.json";
import { instalacion } from "@/observabilidad/version";
import { Encabezado } from "@/ui/base";
import { NovedadesVistas } from "@/ui/version";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Novedades" };

export default async function Novedades() {
  await exigirSesion();
  return <><Encabezado titulo="Novedades" descripcion={`Usas SOREN ${instalacion.version}.`} /><NovedadesVistas version={instalacion.version} />
    <div className="novedades">{(novedades as Novedad[]).map((n) => <article className="panel" key={n.version}><header><h2>{n.version}</h2><span className="menor tenue">{TIPOS_ENTREGA[n.tipo]}</span></header><ul>{n.novedades.map((x) => <li key={x}>{x}</li>)}</ul></article>)}</div></>;
}
