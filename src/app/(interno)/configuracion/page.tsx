import { LISTA_ROLES, PERMISOS, ROLES, type Rol } from "@/dominio/permisos";
import { listarUsuarios } from "@/modulos/identidad";
import { exigencia } from "@/modulos/segundofactor";
import { Encabezado, Estado, Seccion, Tabla } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario, Grupo, Marca } from "@/ui/cliente";
import { crearUsuario, editarUsuario, exigirFactor, restablecerFactor } from "@/web/acciones/direccion";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Usuarios" };
const Roles = ({ actuales = [] }: { actuales?: string[] }) => <Grupo titulo="Roles" nombre="roles">{LISTA_ROLES.map((r) => <Marca key={r} nombre="roles" valor={r} marcado={actuales.includes(r)}>{ROLES[r].nombre}</Marca>)}</Grupo>;
export default async function Usuarios() {
  const { actor } = await exigirSesion("configuracion.administrar");
  const [lista, exige] = [await listarUsuarios(actor), await exigencia(actor)];
  return <><Encabezado titulo="Usuarios y roles" descripcion="Una cuenta desactivada pierde el acceso de inmediato y conserva su historial."><Dialogo boton="Nuevo usuario" clase="boton principal"><Formulario accion={crearUsuario} enviar="Crear cuenta"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="correo" etiqueta="Correo" tipo="email" /><Roles /></Formulario></Dialogo></Encabezado>
    <Tabla filas={lista} vacio={null} columnas={[{ t: "Persona", v: (u) => <><span className="fuerte">{u.nombre}</span><div className="minimo">{u.correo}</div></> }, { t: "Roles", v: (u) => u.roles.map((r) => ROLES[r as Rol]?.nombre ?? r).join(", ") }, { t: "Situación", v: (u) => <Estado v={u.activa ? "activo" : "inactivo"} texto={u.activa ? "Activa" : "Desactivada"} /> }, { t: "Segundo factor", v: (u) => <Estado v={u.con_factor ? "activo" : "inactivo"} texto={u.con_factor ? "Activo" : "Sin activar"} /> }, { t: "Acciones", v: (u) => <div className="acciones"><Dialogo boton="Editar" clase="boton chico" titulo={u.nombre}><Formulario accion={editarUsuario.bind(null, u.id)} limpiar={false}><Roles actuales={u.roles} /><Marca nombre="activa" marcado={u.activa}>Cuenta activa</Marca></Formulario></Dialogo>{u.con_factor && u.id !== actor.id && <Dialogo boton="Restablecer segundo factor" clase="boton chico" titulo={`Restablecer el segundo factor de ${u.nombre}`}><Formulario accion={restablecerFactor.bind(null, u.id)} enviar="Restablecer" riesgo><p>Hazlo solo si perdió su celular y sus códigos de respaldo, y confirma antes en persona o por teléfono que es quien lo pide. Se cerrarán sus sesiones y tendrá que activar uno nuevo.</p></Formulario></Dialogo>}</div> }]} />
    <Seccion titulo="Segundo factor de ingreso" nota="Además de la clave, SOREN pide un código del celular. Así, una clave robada no basta para entrar." accion={exige
      ? <Dialogo boton="Dejar de exigirlo" titulo="Dejar de exigir el segundo factor"><Formulario accion={exigirFactor.bind(null, false)} enviar="Dejar de exigirlo" riesgo><p>Cada persona podrá desactivarlo y las cuentas nuevas entrarán solo con su clave.</p></Formulario></Dialogo>
      : <BotonAccion accion={exigirFactor.bind(null, true)} clase="boton">Exigirlo a todas las personas</BotonAccion>}>
      <p>{exige ? "Se exige a todas las personas. Quien no lo tenga lo activa en su próximo ingreso." : "Es voluntario. Cada persona puede activarlo desde el menú."}</p></Seccion>
    <Seccion titulo="Qué puede hacer cada rol"><div className="par">{LISTA_ROLES.map((r) => <details key={r}><summary>{ROLES[r].nombre}</summary><ul className="menor tenue">{ROLES[r].permisos.map((p) => <li key={p}>{PERMISOS[p]}</li>)}</ul></details>)}</div></Seccion></>;
}
