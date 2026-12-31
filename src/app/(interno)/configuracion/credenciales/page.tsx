import { PERMISOS, PERMISOS_SERVICIO, type Permiso } from "@/dominio/permisos";
import { listarCredenciales } from "@/modulos/identidad";
import { Encabezado, Estado, Momento, Tabla, Vacio } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario, Grupo, Marca } from "@/ui/cliente";
import { crearCredencial, revocarCredencial } from "@/web/acciones/direccion";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Credenciales" };
export default async function Credenciales() {
  const { actor } = await exigirSesion("configuracion.administrar");
  return <><Encabezado titulo="Credenciales de servicio" descripcion="Para LIV y otras integraciones. Ninguna puede aprobar, adjudicar, registrar cobros, liquidar, publicar ni administrar: esas acciones solo se proponen."><Dialogo boton="Nueva credencial" clase="boton principal"><Formulario accion={crearCredencial} enviar="Crear credencial"><div className="par"><Campo nombre="nombre" etiqueta="Servicio" placeholder="Ej.: LIV" /><Campo nombre="dias" etiqueta="Vigencia en días" tipo="number" valor="180" /></div><Grupo titulo="Alcance" nombre="permisos">{PERMISOS_SERVICIO.filter((p) => p !== "proyectos.leer").map((p) => <Marca key={p} nombre="permisos" valor={p}>{PERMISOS[p]}</Marca>)}</Grupo><input type="hidden" name="permisos" value="proyectos.leer" /></Formulario></Dialogo></Encabezado>
    <Tabla filas={await listarCredenciales(actor)} vacio={<Vacio titulo="Sin credenciales">Crea una por servicio, con el menor alcance que necesite.</Vacio>} columnas={[{ t: "Servicio", v: (c) => <><span className="fuerte">{c.nombre}</span><div className="minimo">soren_{c.prefijo}_…</div></> }, { t: "Alcance", v: (c) => c.permisos.map((p) => <div className="menor" key={p}>{PERMISOS[p as Permiso]}</div>) }, { t: "Vence", v: (c) => c.expiraEn && <Momento v={c.expiraEn} /> }, { t: "Último uso", v: (c) => c.ultimoUsoEn ? <Momento v={c.ultimoUsoEn} /> : "Nunca" }, { t: "Situación", v: (c) => c.revocadaEn ? <Estado v="inactivo" texto="Revocada" /> : <BotonAccion accion={revocarCredencial.bind(null, c.id)}>Revocar</BotonAccion> }]} /></>;
}
