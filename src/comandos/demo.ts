import "./entorno";
import { bd, cerrarBd } from "../datos/conexion";
import * as t from "../datos/esquema";
import { hoy, sumarDias } from "../dominio/fechas";
import { permisosDeRoles, type Rol } from "../dominio/permisos";
import { adjudicar } from "../modulos/adjudicacion";
import { columnasDe, crearColumna, escribirValor } from "../modulos/columnas";
import { crearVista } from "../modulos/vistas";
import * as com from "../modulos/comercial";
import { crearPropuesta } from "../modulos/direccion";
import { subirArchivo, vincularEnlace } from "../modulos/documentos";
import { comentar } from "../modulos/elementos";
import * as fin from "../modulos/finanzas";
import { cifrarClave } from "../modulos/identidad";
import type { Actor } from "../modulos/nucleo";
import * as ops from "../modulos/operaciones";
import { crearAcceso, publicar } from "../modulos/portal";
import { evaluarAlertas } from "../modulos/trabajos";

/**
 * Datos ficticios para desarrollo, creados con los mismos casos de uso que la interfaz.
 * La organización queda marcada como demostración y la interfaz lo avisa en todo momento.
 */
if (process.env.NODE_ENV === "production") { console.error("Los datos de demostración no se cargan en producción."); process.exit(1); }
if ((await bd().select().from(t.organizaciones)).length) { console.error("La base ya tiene datos. Usa una base vacía."); process.exit(1); }
const CLAVE = "demostracion-soren";
const claveHash = await cifrarClave(CLAVE);
const [o] = await bd().insert(t.organizaciones).values({ nombre: "GELA (demostración)", esDemostracion: true, exigeSegundoFactor: false }).returning();
await bd().insert(t.correlativos).values([{ organizacionId: o!.id, serie: "proyecto", ultimo: 900 }, { organizacionId: o!.id, serie: "ejecucion", ultimo: 90 }, { organizacionId: o!.id, serie: "mantencion", ultimo: 90 }]);
const persona = async (rol: Rol, nombre: string): Promise<Actor> => {
  const [u] = await bd().insert(t.usuarios).values({ correo: `${rol}@demo.test`, nombre, claveHash }).returning();
  await bd().insert(t.membresias).values({ organizacionId: o!.id, usuarioId: u!.id, roles: [rol] });
  return { tipo: "usuario", id: u!.id, nombre, organizacionId: o!.id, permisos: permisosDeRoles([rol]) };
};
const admin = await persona("administrador", "Administración Demo");
await persona("soporte", "Soporte Demo");
const [direccion, comercial, finanzas, operaciones, colaborador] = [await persona("direccion", "Dirección Demo"), await persona("comercial", "Comercial Demo"), await persona("finanzas", "Finanzas Demo"), await persona("operaciones", "Operaciones Demo"), await persona("colaborador", "Colaborador Demo")];
const d = (n: number) => sumarDias(hoy(), n);
const pdf = (texto: string) => {
  const flujo = `BT /F1 18 Tf 60 760 Td (${texto}) Tj 0 -28 Td /F1 11 Tf (Documento ficticio de demostracion) Tj ET`;
  return Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${flujo.length}>>stream\n${flujo}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`, "latin1");
};
const archivo = (nombre: string, texto: string) => ({ nombre, tipoMime: "application/pdf", datos: pdf(texto) });

// Fases tomadas de la estructura técnica que describe el informe; los plazos son de ejemplo.
await ops.guardarPlantilla(operaciones, { nombre: "Ingeniería", descripcion: "Seis fases, sin alcance BIM", contenido: [
  { nombre: "Análisis inicial", tareas: [{ titulo: "Recopilar antecedentes", dias: 3, subtareas: ["Planos de arquitectura", "Bases técnicas"] }, { titulo: "Revisar normativa aplicable", dias: 2 }] },
  { nombre: "Diseño preliminar", tareas: [{ titulo: "Definir criterios de diseño", dias: 4 }, { titulo: "Anteproyecto", dias: 8, entregable: true }] },
  { nombre: "Validación del cliente", tareas: [{ titulo: "Presentar anteproyecto", dias: 2 }, { titulo: "Incorporar observaciones", dias: 4 }] },
  { nombre: "Cálculos", tareas: [{ titulo: "Memoria de cálculo", dias: 8, entregable: true }] },
  { nombre: "Ingeniería de detalle", tareas: [{ titulo: "Planos de detalle", dias: 12, entregable: true }, { titulo: "Especificaciones técnicas", dias: 5, entregable: true }] },
  { nombre: "Entrega", tareas: [{ titulo: "Revisión interna final", dias: 3 }, { titulo: "Entrega al cliente", dias: 1 }] },
] });
const bim = await ops.guardarPlantilla(operaciones, { nombre: "Ingeniería con BIM", descripcion: "Incluye modelación, coordinación y entrega BIM", contenido: [
  { nombre: "Análisis inicial", tareas: [{ titulo: "Recopilar antecedentes", dias: 3, subtareas: ["Modelo de arquitectura", "Bases técnicas"] }, { titulo: "Plan de ejecución BIM", dias: 3, entregable: true }] },
  { nombre: "Diseño preliminar", tareas: [{ titulo: "Anteproyecto", dias: 10, entregable: true }] },
  { nombre: "Validación del cliente", tareas: [{ titulo: "Incorporar observaciones", dias: 5 }] },
  { nombre: "Cálculos", tareas: [{ titulo: "Memoria de cálculo", dias: 8, entregable: true }] },
  { nombre: "Modelación BIM", tareas: [{ titulo: "Modelar redes principales", dias: 12 }, { titulo: "Modelar equipos", dias: 6 }] },
  { nombre: "Coordinación", tareas: [{ titulo: "Detección de interferencias", dias: 5, subtareas: ["Contra estructura", "Contra otras especialidades"] }] },
  { nombre: "Ingeniería de detalle", tareas: [{ titulo: "Planos desde el modelo", dias: 8, entregable: true }] },
  { nombre: "Entrega BIM", tareas: [{ titulo: "Modelo federado en IFC", dias: 3, entregable: true }] },
] });

const cliente = async (nombre: string, contacto: string) => { const c = await com.crearCliente(comercial, { nombre }); await com.crearContacto(comercial, { clienteId: c.id, nombre: contacto, cargo: "Jefatura de proyectos", correo: `contacto@${nombre.split(" ")[0]!.toLowerCase()}.example` }); return c.id; };
const [austral, mirador, valle] = [await cliente("Austral Inmobiliaria (demo)", "Paula Demo"), await cliente("Mirador Constructora (demo)", "Diego Demo"), await cliente("Valle Hoteles (demo)", "Inés Demo")];

async function ganar(clienteId: string, nombre: string, p: { moneda: string; neto: string; hitos: object[]; inicio: string; plantilla?: string; tipo?: string }) {
  const op = await com.crearOportunidad(comercial, { clienteId, nombre, tipo: p.tipo ?? "proyecto", responsableId: comercial.id, alcance: "Proyecto de climatización y ventilación, con memoria de cálculo, planos y especificaciones." });
  const pr = await com.crearPresupuesto(comercial, op.id, { moneda: p.moneda, neto: p.neto, impuestoPuntos: "19", vigenteHasta: d(20), hitos: p.hitos });
  await com.enviarPresupuesto(comercial, pr.id);
  const doc = await subirArchivo(comercial, { titulo: "Presupuesto v1 aceptado", ambito: "comercial", categoria: "presupuesto", oportunidadId: op.id }, archivo("presupuesto-v1.pdf", nombre));
  await com.aprobarPresupuesto(direccion, pr.id, { documentoVersionId: doc.versionId });
  return (await adjudicar(direccion, pr.id, { nombre, tipo: p.tipo ?? "proyecto", plantillaVersionId: p.plantilla, responsableId: operaciones.id, inicio: p.inicio })).proyectoId;
}
const tres = [{ descripcion: "Anticipo", porcentaje: "40", diasPlazo: 5 }, { descripcion: "Anteproyecto aprobado", porcentaje: "30", diasPlazo: 25 }, { descripcion: "Entrega final", porcentaje: "30", diasPlazo: 60 }];
const torre = await ganar(austral, "Climatización edificio Los Alerces", { moneda: "CLP", neto: "8400000", hitos: tres, inicio: d(-32), plantilla: bim.id });
const hotel = await ganar(valle, "Ventilación hotel Costanera", { moneda: "UF", neto: "210.5", hitos: [{ descripcion: "Anticipo", porcentaje: "50", diasPlazo: 0 }, { descripcion: "Entrega", porcentaje: "50", diasPlazo: 45 }], inicio: d(-12), plantilla: bim.id });
await ganar(austral, "Mantención anual equipos", { moneda: "CLP", neto: "1200000", hitos: [{ descripcion: "Pago único", porcentaje: "100", diasPlazo: 30 }], inicio: d(-3), tipo: "mantencion" });

await ops.modificarEquipo(operaciones, torre, { usuarioId: colaborador.id, funcion: "Modelación BIM" });
await ops.crearHito(operaciones, torre, { nombre: "Anteproyecto aprobado", fecha: d(-6) });
await ops.crearHito(operaciones, torre, { nombre: "Modelo coordinado", fecha: d(9) });
await ops.crearHito(operaciones, hotel, { nombre: "Entrega de anteproyecto", fecha: d(5) });
const plan = await ops.planDe(operaciones, torre);
await ops.alternarHito(operaciones, plan.hitos[0]!.id);
const principales = plan.tareas.filter((x) => !x.padre_id);
for (const [i, x] of principales.entries()) {
  if (i < 5) { for (const s of plan.tareas.filter((y) => y.padre_id === x.id)) await ops.cambiarEstadoTarea(operaciones, s.id, "completada"); await ops.cambiarEstadoTarea(operaciones, x.id, "completada"); }
  if (i === 5 || i === 6) await ops.actualizarTarea(operaciones, x.id, { titulo: x.titulo, faseId: x.fase_id, inicio: x.inicio, vence: x.vence, responsableId: colaborador.id, requiere: i === 6 ? [principales[5]!.id] : [] });
}
// Responsables y prioridades de ejemplo, para que los tableros muestren trabajo repartido entre personas.
for (const [i, x] of principales.entries()) if (i !== 5 && i !== 6) await ops.actualizarTarea(operaciones, x.id, { responsableId: [operaciones, colaborador, admin][i % 3]!.id, prioridad: ["media", "alta", "baja", "critica"][i % 4] }, true);
await ops.cambiarEstadoTarea(colaborador, principales[5]!.id, "en_curso");
for (const [i, x] of (await ops.planDe(operaciones, hotel)).tareas.filter((y) => !y.padre_id).entries()) if (i < 6) await ops.actualizarTarea(operaciones, x.id, { responsableId: [admin, operaciones][i % 2]!.id, prioridad: i ? "media" : "alta" }, true);
await comentar(operaciones, "tarea", principales[5]!.id, "Quedan los ramales del piso 3 por la observación del cliente.");
await comentar(colaborador, "tarea", principales[5]!.id, "Los termino esta semana y aviso para la coordinación.");
await ops.cambiarFase(operaciones, torre, plan.fases[4]!.id);
const plano = await subirArchivo(operaciones, { titulo: "Anteproyecto climatización", categoria: "plano", proyectoId: torre }, archivo("anteproyecto.pdf", "Anteproyecto Los Alerces"));
await vincularEnlace(operaciones, { titulo: "Modelo federado en la nube", categoria: "modelo", proyectoId: torre, enlace: "https://example.com/modelo" });
const entregables = await ops.entregablesDe(operaciones, torre);
const ante = entregables.find((x) => x.nombre === "Anteproyecto")!;
await ops.revisarEntregable(operaciones, ante.id, { estado: "en_revision", documentoId: plano.documentoId });
await ops.revisarEntregable(operaciones, ante.id, { estado: "observado", observaciones: "Ajustar trazado en el piso 3." });
await ops.revisarEntregable(operaciones, ante.id, { estado: "en_revision" });
await ops.revisarEntregable(operaciones, ante.id, { estado: "aprobado" });

const [p1, p2] = [await fin.crearParticipante(finanzas, { nombre: "Ingeniería A (demo)", tipo: "persona" }), await fin.crearParticipante(finanzas, { nombre: "Empresa (demo)", tipo: "empresa" })];
await fin.crearAcuerdo(finanzas, torre, { vigenteDesde: d(-32), partes: [{ participanteId: p1.id, porcentaje: "40" }, { participanteId: p2.id, porcentaje: "60" }] });
const cuotas = (await fin.listarCuotas(finanzas, { proyectoId: torre })).filas;
await fin.registrarCobro(finanzas, { fecha: d(-26), moneda: "CLP", origen: "Transferencia (demo)", referencia: "DEMO-001", aplicaciones: [{ cuotaId: cuotas[0]!.id, monto: "3998400" }] });
await fin.registrarCobro(finanzas, { fecha: d(-4), moneda: "CLP", origen: "Transferencia (demo)", referencia: "DEMO-002", aplicaciones: [{ cuotaId: cuotas[1]!.id, monto: "1500000" }] });
const cobros = (await fin.listarCobros(finanzas, { proyectoId: torre })).filas;
await fin.distribuirCobro(finanzas, cobros.find((x) => x.referencia === "DEMO-001")!.aplicacion_id);
const parte = (await fin.listarLiquidaciones(finanzas, { proyectoId: torre })).filas.find((x) => x.participante.startsWith("Ingeniería"))!;
await fin.pagarParticipante(finanzas, parte.id, { fecha: d(-20), monto: "800000", referencia: "DEMO-P1" });
await fin.crearGasto(finanzas, { tipo: "fijo", concepto: "Licencias de software (demo)", moneda: "CLP", monto: "185000", fecha: d(-2), vence: d(4) });
await fin.crearGasto(finanzas, { tipo: "rendicion", concepto: "Traslado a terreno (demo)", moneda: "CLP", monto: "42500", fecha: d(-8), proyectoId: torre, participanteId: p1.id });

await publicar(operaciones, torre, { estado: "En desarrollo", resumen: "El anteproyecto fue aprobado y avanzamos en la modelación de las redes principales.", avance: "Se incorporaron las observaciones del piso 3 y comenzó la modelación BIM.", hitos: plan.hitos.map((h) => h.id), entregables: [ante.id], documentos: [plano.versionId] });
const acceso = await crearAcceso(operaciones, { nombre: "Paula Demo", correo: "paula@austral.example", dias: 30, proyectos: [torre] });

const op1 = await com.crearOportunidad(comercial, { clienteId: mirador, nombre: "Extracción de humos estacionamiento", esLicitacion: true, responsableId: comercial.id, cierreEstimado: d(15) });
const b1 = await com.crearPresupuesto(comercial, op1.id, { moneda: "CLP", neto: "5600000", impuestoPuntos: "19", vigenteHasta: d(4), hitos: tres });
await com.enviarPresupuesto(comercial, b1.id);
await com.registrarSeguimiento(comercial, { oportunidadId: op1.id, detalle: "Revisan la propuesta con su equipo técnico.", proximaAccion: "Llamar para resolver dudas", proximaFecha: d(2) });
await com.crearOportunidad(comercial, { clienteId: valle, nombre: "Calefacción spa", responsableId: comercial.id, cierreEstimado: d(40) });
const op3 = await com.crearOportunidad(comercial, { clienteId: mirador, nombre: "Edificio Las Condes" });
// Oportunidades en cada etapa, para ver el río de Comercial con montos y seguimientos distintos.
for (const x of [
  { c: valle, nombre: "Piscina temperada", neto: "12400000", hasta: "borrador", paso: "Pedir planos de arquitectura", en: 3 },
  { c: austral, nombre: "Torre Atlántico", neto: "9300000", hasta: "borrador", paso: "Visita a terreno", en: 9 },
  { c: mirador, nombre: "Bodega frigorífica", neto: "3200000", hasta: "enviado", paso: "Enviar aclaraciones", en: -3 },
  { c: valle, nombre: "Lavandería central", neto: "185", moneda: "UF", hasta: "enviado", paso: "Llamar por la propuesta", en: 5 },
  { c: austral, nombre: "Ampliación etapa 2", neto: "7900000", hasta: "aprobado", paso: "Confirmar fecha de inicio", en: 1 },
] as const) {
  const o = await com.crearOportunidad(comercial, { clienteId: x.c, nombre: x.nombre, responsableId: comercial.id, cierreEstimado: d(25) });
  const p = await com.crearPresupuesto(comercial, o.id, { moneda: "moneda" in x ? x.moneda : "CLP", neto: x.neto, impuestoPuntos: "19", vigenteHasta: d(25), hitos: tres });
  if (x.hasta !== "borrador") await com.enviarPresupuesto(comercial, p.id);
  if (x.hasta === "aprobado") await com.aprobarPresupuesto(direccion, p.id, { documentoVersionId: (await subirArchivo(comercial, { titulo: "Presupuesto v1 aceptado", ambito: "comercial", categoria: "presupuesto", oportunidadId: o.id }, archivo("presupuesto-v1.pdf", x.nombre))).versionId });
  await com.registrarSeguimiento(comercial, { oportunidadId: o.id, detalle: "Conversación inicial con el cliente.", proximaAccion: x.paso, proximaFecha: d(x.en) });
}
await com.cambiarEstadoOportunidad(comercial, op3.id, { estado: "perdida", motivoPerdida: "El cliente eligió una oferta con menor plazo." });
await ops.crearTarea(direccion, { titulo: "Definir política de respaldos", responsableId: direccion.id, vence: d(7), prioridad: "alta" });
await crearPropuesta({ tipo: "servicio", id: null, nombre: "LIV (demostración)", organizacionId: o!.id, permisos: new Set(["proyectos.leer", "proyectos.leer_todos", "propuestas.crear", "finanzas.leer"]) }, { tipo: "cuota.reprogramar", datos: { cuotaId: cuotas[2]!.id, fechaPrevista: d(45), motivo: "La entrega final se movió dos semanas" }, justificacion: "El hito de coordinación se reprogramó y la cuota final depende de la entrega." });
// Columnas propias de ejemplo, como las que la empresa agregaría a sus tableros.
const disciplina = await crearColumna(operaciones, "proyecto", { titulo: "Disciplina", tipo: "estado", opciones: [{ t: "Climatización", c: "azul" }, { t: "Ventilación", c: "turquesa" }, { t: "Mantención", c: "morado" }] });
const superficie = await crearColumna(operaciones, "proyecto", { titulo: "Superficie", tipo: "numero", sufijo: "m²", suma: true }), carpeta = await crearColumna(operaciones, "proyecto", { titulo: "Carpeta", tipo: "enlace" });
const etiquetas = (await columnasDe(operaciones, "proyecto")).find((c) => c.id === disciplina.id)!.opciones;
for (const [id, i, m2] of [[torre, 0, "12.480,5"], [hotel, 1, "6.200"]] as const) { await escribirValor(operaciones, "proyecto", id, disciplina.id, etiquetas[i]!.id); await escribirValor(operaciones, "proyecto", id, superficie.id, m2); }
await escribirValor(operaciones, "proyecto", torre, carpeta.id, "https://example.com/los-alerces");
// Vistas guardadas de ejemplo.
await crearVista(operaciones, "proyectos", { nombre: "Por disciplina", equipo: true }, { forma: "tabla", busqueda: "", filtros: { estado: ["en_desarrollo"] }, orden: null, agrupar: disciplina.id, ocultas: [carpeta.id] });
await crearVista(comercial, "oportunidades", { nombre: "Negociación en tablero", equipo: true }, { forma: "tablero", busqueda: "", filtros: {}, orden: { col: "nombre", desc: false }, agrupar: null, ocultas: [] });
await evaluarAlertas(o!.id);

console.log(`Datos de demostración cargados.\nCuentas: administrador, direccion, comercial, finanzas, operaciones, colaborador y soporte, todas @demo.test\nClave común: ${CLAVE}\nPortal del cliente: ${acceso.enlace}`);
await cerrarBd();
