import Link from "next/link";
import { hoy, sumarDias } from "@/dominio/fechas";
import { agenda } from "@/modulos/operaciones";
import { Encabezado, Fecha, uno, Vacio, type Params } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Calendario" };
const mover = (mes: string, n: number) => { const d = new Date(`${mes}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const RUTA = { hito: "plan", tarea: "plan", entregable: "entregables" }, CLASE = { hito: "Hito", tarea: "Tarea", entregable: "Entregable" };
export default async function Calendario({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const v = uno(await searchParams, "mes"), mes = v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : hoy().slice(0, 7);
  const primero = `${mes}-01`, ultimo = sumarDias(`${mover(mes, 1)}-01`, -1);
  const corrimiento = (new Date(`${primero}T00:00:00Z`).getUTCDay() + 6) % 7;
  const inicio = sumarDias(primero, -corrimiento), semanas = Math.ceil((corrimiento + Number(ultimo.slice(8))) / 7);
  const eventos = await agenda(actor, inicio, sumarDias(inicio, semanas * 7 - 1));
  const delMes = eventos.filter((e) => e.fecha >= primero && e.fecha <= ultimo);
  const nombre = new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${primero}T00:00:00Z`));
  return <><Encabezado titulo={`Calendario de ${nombre}`} descripcion="Hitos, entregables y vencimientos de los proyectos en desarrollo."><Link className="boton" href={`?mes=${mover(mes, -1)}`}>Mes anterior</Link><Link className="boton" href="/operaciones/calendario">Hoy</Link><Link className="boton" href={`?mes=${mover(mes, 1)}`}>Mes siguiente</Link></Encabezado>
    <div className="calendario">{["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => <div className="cab" key={d}>{d}</div>)}{Array.from({ length: semanas * 7 }, (_, i) => { const f = sumarDias(inicio, i), e = eventos.filter((x) => x.fecha === f); return <div key={f} className={`dia ${f.startsWith(mes) ? "" : "fuera"} ${f === hoy() ? "hoy" : ""}`}><time dateTime={f}>{Number(f.slice(8))}</time>{e.slice(0, 4).map((x) => <Link key={x.clase + x.id} data-c={x.clase} data-ok={x.cumplido} title={`${CLASE[x.clase]} · ${x.codigo} · ${x.titulo}`} href={`/proyectos/${x.proyecto_id}/${RUTA[x.clase]}`}>{x.codigo} {x.titulo}</Link>)}{e.length > 4 && <span className="tenue">y {e.length - 4} más</span>}</div>; })}</div>
    <div className="agenda-movil">{delMes.length ? <ul className="lista">{delMes.map((x) => <li key={x.clase + x.id}><div className="fila"><Link href={`/proyectos/${x.proyecto_id}/${RUTA[x.clase]}`}>{x.titulo}</Link><Fecha v={x.fecha} /></div><span className="minimo">{CLASE[x.clase]} · {x.codigo}</span></li>)}</ul> : <Vacio titulo="Sin eventos este mes" />}</div>
    <p className="minimo">Línea amarilla: hito. Azul: entregable. Gris: tarea. Tachado: cumplido.</p></>;
}
