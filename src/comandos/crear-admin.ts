import "./entorno";
import { randomBytes } from "node:crypto";
import { bd, cerrarBd } from "../datos/conexion";
import * as t from "../datos/esquema";
import { cifrarClave } from "../modulos/identidad";

/** Crea la organización y su primera cuenta. Solo funciona con la base vacía. */
const [organizacion, correo, nombre] = process.argv.slice(2);
if (!organizacion || !correo?.includes("@") || !nombre) { console.error('Uso: admin:crear "Organización" correo@empresa.cl "Nombre completo"'); process.exit(1); }
if ((await bd().select().from(t.organizaciones)).length) { console.error("Ya existe una organización. Crea las demás cuentas desde Configuración."); process.exit(1); }
const clave = randomBytes(12).toString("base64url");
const claveHash = await cifrarClave(clave);
await bd().transaction(async (tx) => {
  const [o] = await tx.insert(t.organizaciones).values({ nombre: organizacion }).returning();
  const [u] = await tx.insert(t.usuarios).values({ correo: correo.toLowerCase(), nombre, claveHash, debeCambiarClave: true }).returning();
  await tx.insert(t.membresias).values({ organizacionId: o!.id, usuarioId: u!.id, roles: ["administrador"] });
  // Las series continúan después del último código usado en Monday (ID-0167, ID-002E e ID-004M).
  await tx.insert(t.correlativos).values([{ organizacionId: o!.id, serie: "proyecto", ultimo: 167 }, { organizacionId: o!.id, serie: "ejecucion", ultimo: 2 }, { organizacionId: o!.id, serie: "mantencion", ultimo: 4 }]);
  await tx.insert(t.auditoria).values({ organizacionId: o!.id, actorTipo: "sistema", actorNombre: "Instalación", accion: "organizacion.crear", entidad: "organizacion", entidadId: o!.id, visibilidad: "direccion.leer", resumen: `Creó la organización ${organizacion}` });
});
console.log(`Cuenta creada para ${correo}\nClave inicial (se pedirá cambiarla): ${clave}`);
await cerrarBd();
