import { PERMISOS, type Permiso } from "@/dominio/permisos";
import { listarActividad } from "@/modulos/direccion";
import { listarCredenciales } from "@/modulos/identidad";
import { Actividad, Encabezado, entero, Estado, Momento, Paginacion, Seccion, Tabla, Vacio, type Params } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Acciones de LIV" };
export default async function Liv({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("direccion.leer");
  const p = await searchParams;
  const [cred, r] = await Promise.all([listarCredenciales(actor), listarActividad(actor, { actorTipo: "servicio", pagina: entero(p) })]);
  return <><Encabezado titulo="Acciones de LIV y otros servicios" descripcion="Lo que han hecho las integraciones por la API y con qué alcance. SOREN funciona igual si están desconectadas." />
    <Seccion titulo="Credenciales"><Tabla filas={cred} vacio={<Vacio titulo="LIV aún no está conectado">Un administrador puede crear su credencial en Configuración, Credenciales.</Vacio>} columnas={[{ t: "Servicio", v: (c) => <span className="fuerte">{c.nombre}</span> }, { t: "Puede", v: (c) => c.permisos.map((x) => <div key={x} className="menor">{PERMISOS[x as Permiso] ?? x}</div>) }, { t: "Último uso", v: (c) => c.ultimoUsoEn ? <Momento v={c.ultimoUsoEn} /> : "Nunca" }, { t: "Situación", v: (c) => <Estado v={c.revocadaEn || (c.expiraEn && c.expiraEn < new Date()) ? "inactivo" : "activo"} texto={c.revocadaEn ? "Revocada" : c.expiraEn && c.expiraEn < new Date() ? "Vencida" : "Vigente"} /> }]} /></Seccion>
    <Seccion titulo="Acciones registradas"><Actividad filas={r.filas} conProyecto /><Paginacion p={r} ruta="/direccion/liv" params={p} /></Seccion></>;
}
