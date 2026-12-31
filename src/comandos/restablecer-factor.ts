import "./entorno";
import { cerrarBd } from "../datos/conexion";
import { restablecer, usuarioPorCorreo } from "../modulos/segundofactor";

/** Último recurso, con acceso al servidor: cuando quien administra perdió su celular y sus códigos y nadie más puede restablecerlo. */
const u = await usuarioPorCorreo(process.argv[2] ?? "");
if (!u) { console.error("Uso: factor:restablecer correo@empresa.cl (de una cuenta que exista)"); process.exit(1); }
try {
  await restablecer({ tipo: "sistema", id: null, nombre: "Administración del servidor", organizacionId: u.organizacionId, permisos: new Set(["configuracion.administrar"]) }, u.id);
  console.log("Segundo factor restablecido. Se cerraron sus sesiones y podrá activar uno nuevo al ingresar.");
} catch (e) { console.error((e as Error).message); process.exitCode = 1; }
await cerrarBd();
