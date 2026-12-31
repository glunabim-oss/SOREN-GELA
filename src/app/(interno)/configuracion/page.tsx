import { LISTA_ROLES, PERMISOS, ROLES, type Rol } from "@/dominio/permisos";
import { listarUsuarios } from "@/modulos/identidad";
import { Encabezado, Estado, Seccion, Tabla } from "@/ui/base";
import { Campo, Dialogo, Formulario, Grupo, Marca } from "@/ui/cliente";
import { crearUsuario, editarUsuario } from "@/web/acciones/direccion";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Usuarios" };
const Roles = ({ actuales = [] }: { actuales?: string[] }) => <Grupo titulo="Roles" nombre="roles">{LISTA_ROLES.map((r) => <Marca key={r} nombre="roles" valor={r} marcado={actuales.includes(r)}>{ROLES[r].nombre}</Marca>)}</Grupo>;
export default async function Usuarios() {
  const { actor } = await exigirSesion("configuracion.administrar");
  const lista = await listarUsuarios(actor);
  return <><Encabezado titulo="Usuarios y roles" descripcion="Una cuenta desactivada pierde el acceso de inmediato y conserva su historial."><Dialogo boton="Nuevo usuario" clase="boton principal"><Formulario accion={crearUsuario} enviar="Crear cuenta"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="correo" etiqueta="Correo" tipo="email" /><Roles /></Formulario></Dialogo></Encabezado>
    <Tabla filas={lista} vacio={null} columnas={[{ t: "Persona", v: (u) => <><span className="fuerte">{u.nombre}</span><div className="minimo">{u.correo}</div></> }, { t: "Roles", v: (u) => u.roles.map((r) => ROLES[r as Rol]?.nombre ?? r).join(", ") }, { t: "Situación", v: (u) => <Estado v={u.activa ? "activo" : "inactivo"} texto={u.activa ? "Activa" : "Desactivada"} /> }, { t: "Acciones", v: (u) => <Dialogo boton="Editar" clase="boton chico" titulo={u.nombre}><Formulario accion={editarUsuario.bind(null, u.id)} limpiar={false}><Roles actuales={u.roles} /><Marca nombre="activa" marcado={u.activa}>Cuenta activa</Marca></Formulario></Dialogo> }]} />
    <Seccion titulo="Qué puede hacer cada rol"><div className="par">{LISTA_ROLES.map((r) => <details key={r}><summary>{ROLES[r].nombre}</summary><ul className="menor tenue">{ROLES[r].permisos.map((p) => <li key={p}>{PERMISOS[p]}</li>)}</ul></details>)}</div></Seccion></>;
}
