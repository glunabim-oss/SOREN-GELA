import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CONTRATOS, MODULOS } from "../../src/contratos";
import { especificacion } from "../../src/contratos/api";
import { interpretarPrivilegios, ROLES_BD, TABLAS } from "../../src/datos/roles";
import { ALERTAS_TECNICAS, SEVERIDADES } from "../../src/dominio/alertas-tecnicas";
import { VISIBILIDAD } from "../../src/dominio/auditoria";
import { CATALOGO } from "../../src/dominio/errores";
import { PERMISOS, PERMISOS_SERVICIO, ROLES, type Permiso } from "../../src/dominio/permisos";

/** Documentos que salen del código. Con --comprobar no escribe: falla si alguno quedó desactualizado. */
const AVISO = "> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.\n";
const celda = (x: string) => x.replaceAll("|", "\\|").replaceAll("\n", " ");
const tabla = (cab: string[], filas: string[][]) => [`| ${cab.join(" | ")} |`, `|${cab.map(() => "---").join("|")}|`, ...filas.map((f) => `| ${f.map(celda).join(" | ")} |`)].join("\n");
const lista = (x: readonly string[]) => x.map((v) => `- ${v}`).join("\n");
const cod = (x: readonly string[]) => (x.length ? x.map((v) => `\`${v}\``).join(", ") : "Ninguno");
const salida: Record<string, string> = {};

for (const [nombre, { ficha, operaciones }] of Object.entries(MODULOS)) {
  const ops = Object.entries(operaciones).map(([k]) => [k, CONTRATOS[k as keyof typeof CONTRATOS]] as const);
  salida[`docs/contratos/${nombre}.md`] = [`# Módulo ${nombre}\n`, AVISO, `${ficha.responsabilidad}\n`,
    `**Tablas que controla:** ${cod(ficha.tablas)}\n`,
    ficha.escribeFuera ? `**Escrituras acordadas en tablas de otro módulo:**\n\n${lista(Object.entries(ficha.escribeFuera).map(([k, v]) => `\`${k}\`: ${v}`))}\n` : "",
    `**Módulos que puede usar:** ${cod(ficha.usa)}\n`, `**Reglas que protege:**\n\n${lista(ficha.reglas)}\n`, `**Transacciones:** ${ficha.transacciones}\n`,
    ops.length ? `## Operaciones\n\n${tabla(["Operación", "Permisos", "Errores", "Eventos de auditoría", "Al repetir"], ops.map(([k, c]) => [`[${k.split(".")[1]}](#${k.split(".")[1]!.toLowerCase()})`, c.permisos.length ? cod(c.permisos) : "Condición", cod(c.errores), cod(c.auditoria), c.repeticion]))}\n` : "No ofrece operaciones propias.\n",
    ...ops.map(([k, c]) => [`### ${k.split(".")[1]}\n`, `${c.resumen}\n`, lista([`**Entrada:** ${c.entrada}`, `**Actor:** ${c.permisos.length ? cod(c.permisos) : ""}${c.acceso ? `${c.permisos.length ? ". " : ""}${c.acceso}` : ""}`, ...(c.precondiciones.length ? [`**Precondiciones:** ${c.precondiciones.join(" ")}`] : []), `**Resultado:** ${c.resultado}`, `**Errores:** ${cod(c.errores)}`, ...(c.efectos ? [`**Efectos secundarios:** ${c.efectos.join(" ")}`] : []), `**Repetición:** ${c.repeticion}`, `**Concurrencia:** ${c.concurrencia}`, `**Auditoría:** ${cod(c.auditoria)}`]), ""].join("\n")),
  ].filter(Boolean).join("\n");
}
salida["docs/contratos/README.md"] = [`# Contratos de los módulos\n`, AVISO, "Todo caso de uso que cambia datos o entrega un archivo pasa por `operacion()`, que lo une a su contrato. En las pruebas, un error o evento no declarado hace fallar la operación. Los errores técnicos (`5xx`) pueden ocurrir en cualquiera y no se repiten en cada contrato.\n",
  tabla(["Módulo", "Responsabilidad", "Usa", "Operaciones"], Object.entries(MODULOS).map(([k, m]) => [`[${k}](${k}.md)`, m.ficha.responsabilidad, cod(m.ficha.usa), String(Object.keys(m.operaciones).length)])), ""].join("\n");

const roles = Object.entries(ROLES), permisos = Object.entries(PERMISOS) as [Permiso, string][];
salida["docs/matriz-permisos.md"] = [`# Matriz de permisos\n`, AVISO, "## Personas y servicios\n",
  "Una persona puede tener varios roles. «Servicio» es el máximo que puede recibir una credencial como la de LIV, no lo que recibe por defecto.\n",
  tabla(["Permiso", ...roles.map(([, r]) => r.nombre), "Servicio"], permisos.map(([p, d]) => [`${d}<br>\`${p}\``, ...roles.map(([, r]) => ((r.permisos as readonly Permiso[]).includes(p) ? "Sí" : "")), (PERMISOS_SERVICIO as readonly Permiso[]).includes(p) ? "Sí" : ""])),
  "\n## Quién ve cada evento de auditoría\n", tabla(["Registro", "Permiso para verlo"], Object.entries(VISIBILIDAD).map(([k, v]) => [k, v ? `\`${v}\`` : k === "documento" ? "Según su ámbito: proyecto, comercial o finanzas" : "El del área afectada por la propuesta"])),
  "\n## Usuarios de base de datos\n", "Cada proceso se conecta con el suyo. `soren_migraciones` es dueño de las tablas y solo lo usa la instalación. Entre paréntesis, las únicas columnas permitidas.\n",
  tabla(["Tabla o vista", ...ROLES_BD], Object.entries(TABLAS).sort(([a], [b]) => a.localeCompare(b)).map(([t, p]) => [`\`${t}\``, ...ROLES_BD.map((r) => (r === "respaldo" && !p[r] ? "SELECT" : p[r] ? interpretarPrivilegios(p[r]).join(", ").replaceAll('"', "") : ""))])), ""].join("\n");
salida["docs/catalogo-errores.md"] = [`# Catálogo de errores\n`, AVISO, "El código es estable; el mensaje puede cambiar. Los `5xx` se registran como incidente y muestran un código de correlación.\n", tabla(["Código", "HTTP", "Qué significa", "Quién lo resuelve"], Object.entries(CATALOGO).map(([k, c]) => [`\`${k}\``, String(c.http), c.significado, c.resuelve])), ""].join("\n");
salida["docs/alertas.md"] = [`# Alertas técnicas\n`, AVISO, lista(Object.values(SEVERIDADES)), "",
  "Las internas las evalúa el worker cada minuto. Las externas dependen del monitor instalado fuera del servidor, que también vigila al propio worker. Lo ocurrido en una misma evaluación sale en un solo aviso y una alerta abierta no se vuelve a avisar.\n",
  "**Canal:** el webhook `AVISOS_WEBHOOK`, sin configurar. Hasta definirlo, las alertas solo se ven en Soporte técnico. **Responsables:** son roles; falta asignar personas y horarios, por lo que hoy no existe atención continua.\n",
  tabla(["Alerta", "Severidad", "Condición", "Se abre tras", "Se recupera con", "Responsable", "Origen", "Procedimiento"], Object.values(ALERTAS_TECNICAS).map((a) => [a.titulo, a.severidad, a.condicion, a.minutos ? `${a.minutos} min` : "Inmediata", a.recuperacion, a.responsable, a.origen, `[${a.procedimiento}](procedimientos/${a.procedimiento}.md)`])), ""].join("\n");
salida["docs/openapi.json"] = `${JSON.stringify(especificacion(), null, 2)}\n`;

const comprobar = process.argv.includes("--comprobar"), desvios: string[] = [];
mkdirSync("docs/contratos", { recursive: true });
for (const [ruta, texto] of Object.entries(salida)) {
  let actual = ""; try { actual = readFileSync(ruta, "utf8"); } catch { /* todavía no existe */ }
  if (actual === texto) continue;
  if (comprobar) desvios.push(ruta); else writeFileSync(ruta, texto);
}
if (desvios.length) { console.error(`Desactualizados: ${desvios.join(", ")}. Ejecuta npm run docs:generar.`); process.exit(1); }
console.log(`${Object.keys(salida).length} documentos ${comprobar ? "al día" : "generados"}`);
