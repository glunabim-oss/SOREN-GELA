import { aTexto, aUnidades, type Moneda } from "@/dominio/dinero";
import { claves, ENTREGABLE, etiqueta, GASTO, OPORTUNIDAD, PROYECTO, siguientes, TAREA, type MAPAS } from "@/dominio/estados";
import { hoy, sumarDias } from "@/dominio/fechas";
import type { RegistroColumna } from "@/dominio/columnas";
import { columnasDe, puedeAdministrar, valoresDe, type ValorPropio } from "@/modulos/columnas";
import { colorDe, colorEtiqueta, PALETA } from "@/ui/colores";
import { listarClientes, listarOportunidades, opcionesClientes } from "@/modulos/comercial";
import { listarDocumentos } from "@/modulos/documentos";
import { contarComentarios } from "@/modulos/elementos";
import { flujoCaja, listarCobros, listarCuotas, listarGastos, listarLiquidaciones, type FilaParte } from "@/modulos/finanzas";
import { listarPersonas, puede, type Actor } from "@/modulos/nucleo";
import { puedeCompartir, vistasDe } from "@/modulos/vistas";
import { VALOR_OCULTO } from "@/dominio/vistas";
import { entregablesDe, fasesPorProyecto, listarProyectos, listarTareas, planDe, type FilaTarea } from "@/modulos/operaciones";
import { claveDe, type Columna, type DatosTablero, type Fila, type Grupo, type Opcion, type Pedido, type SinVistas, type Valor } from "./tipos";

/** Un tablero carga sus filas completas para filtrar y sumar en pantalla; si hay más, lo dice. */
const TOPE = 500;
const avisoTope = (r: { total: number; filas: unknown[] }) => (r.total > r.filas.length ? `Se muestran ${r.filas.length} de ${r.total} registros. Las sumas y los filtros consideran solo los que ves.` : undefined);
const ops = (l: readonly string[]): Opcion[] => l.map((v) => ({ v, t: etiqueta(v), c: colorDe(v) }));
const grupos = (l: readonly string[], plural: Record<string, string> = {}): Grupo[] => l.map((v) => ({ id: v, t: plural[v] ?? etiqueta(v), c: colorDe(v) }));
const cambios = (e: keyof typeof MAPAS, actual: string) => ops([actual, ...siguientes(e, actual)]);
const gente = (l: { id: string; nombre: string }[]): Opcion[] => l.map((p) => ({ v: p.id, t: p.nombre }));
const de = (id: string | null, nombre: string | null): Valor => (id ? { id, t: nombre ?? "" } : null);
const monto = (v: string | null, m: Moneda | null): Valor => (v !== null && m ? { m, v } : null);
const PRIORIDAD: Columna = { id: "prioridad", t: "Prioridad", tipo: "estado", ancho: 120, opciones: ops(["critica", "alta", "media", "baja"]), nota: "Orden de atención dentro del trabajo abierto." };
const TIPO: Columna = { id: "tipo", t: "Tipo", tipo: "opcion", ancho: 120, opciones: ops(["proyecto", "ejecucion", "mantencion"]) };
const enlaceProyecto = (id: string | null, codigo: string | null, sub = ""): Valor => (id && codigo ? { t: codigo, href: `/proyectos/${id}${sub}` } : null);

/* ---------- Columnas de la empresa ---------- */
const DONDE: Record<RegistroColumna, string> = { cliente: "la cartera de clientes", oportunidad: "oportunidades y licitaciones", proyecto: "el Master de proyectos", tarea: "el plan de todos los proyectos y las tareas generales", entregable: "los entregables de todos los proyectos", cuota: "las cuotas de todos los proyectos", gasto: "gastos, rendiciones y gastos fijos" };
const valorPropio = (v: ValorPropio): Valor => v.usuario_id ? { id: v.usuario_id, t: v.persona ?? "" } : v.numero !== null ? Number(v.numero) : v.opcion_id ?? v.fecha ?? v.si ?? v.texto;
/** Agrega al tablero las columnas que creó la empresa y sus valores para las filas que ya se van a mostrar. */
async function conVistas(a: Actor, d: SinVistas): Promise<DatosTablero> {
  const comparte = puedeCompartir(a, d.id), lista = await vistasDe(a, d.id);
  // Quien no administra las vistas puede ver menos filas que quien las creó: un filtro no le revela, por ejemplo, el código de un proyecto ajeno.
  const visibles = (id: string) => { const c = d.columnas.find((x) => x.id === id); return c && (c.tipo === "enlace" || (c.tipo === "opcion" && !c.opciones)) ? new Set(d.filas.map((f) => claveDe(c, f))) : null; };
  const cubrir = (f: Record<string, string[]>) => Object.fromEntries(Object.entries(f).map(([id, l]) => { const v = visibles(id); return [id, v ? [...new Set(l.map((x) => (v.has(x) ? x : VALOR_OCULTO)))] : l]; }));
  return { ...d, vistas: { comparte, lista: comparte ? lista : lista.map((v) => (v.equipo ? { ...v, contenido: { ...v.contenido, filtros: cubrir(v.contenido.filtros) } } : v)) } };
}
async function conPropias(a: Actor, registro: RegistroColumna, edita: boolean, d: SinVistas): Promise<DatosTablero> {
  const todas = await columnasDe(a, registro), administra = !!d.editor && puedeAdministrar(a, registro), activas = todas.filter((c) => !c.archivada);
  const propias = administra || todas.length ? { registro, donde: DONDE[registro], administra, archivadas: todas.filter((c) => c.archivada).map((c) => ({ id: c.id, t: c.titulo })) } : undefined;
  if (!activas.length) return conVistas(a, { ...d, propias });
  const [valores, personas] = await Promise.all([valoresDe(a, registro, d.filas.flatMap((f) => [f.id, ...(f.sub ?? []).map((s) => s.id)])), activas.some((c) => c.tipo === "persona") ? listarPersonas(a) : []]);
  const enlaces = new Set(activas.filter((c) => c.tipo === "enlace").map((c) => c.id)), por = Map.groupBy(valores, (v) => v.registro_id);
  const completar = (f: Fila): Fila => ({ ...f, celdas: { ...f.celdas, ...Object.fromEntries((por.get(f.id) ?? []).map((v) => [v.columna_id, enlaces.has(v.columna_id) ? { t: v.texto!.replace(/^https?:\/\/(www\.)?|\/$/g, ""), href: v.texto! } : valorPropio(v)])) }, ...(f.sub && { sub: f.sub.map(completar) }) });
  return conVistas(a, { ...d, propias, filas: d.filas.map(completar), columnas: [...d.columnas, ...activas.map((c): Columna => ({ id: c.id, t: c.titulo, tipo: c.tipo, propia: true, edita, vaciable: true, suma: c.suma, sufijo: c.sufijo ? ` ${c.sufijo}` : undefined,
    opciones: c.tipo === "persona" ? gente(personas) : c.tipo === "estado" ? c.opciones.map((o) => ({ v: o.id, t: o.t, c: colorEtiqueta(o.c), color: o.c, fuera: o.archivada })) : undefined }))] });
}

/* ---------- Comercial ---------- */
export async function tableroClientes(a: Actor, f: { q?: string } = {}): Promise<DatosTablero> {
  const edita = puede(a, "comercial.editar"), [r, com] = await Promise.all([listarClientes(a, { porPagina: TOPE }), contarComentarios(a, "cliente")]);
  return conPropias(a, "cliente", edita, {
    id: "clientes", editor: "clientes", campoNombre: edita ? "nombre" : undefined, columnaNombre: "Cliente", columnaGrupo: "estado", panel: true, busqueda: f.q, aviso: avisoTope(r),
    grupos: [{ id: "activo", t: "Activos", c: colorDe("activo"), agrega: edita }, { id: "inactivo", t: "Inactivos", c: colorDe("inactivo") }, { id: "bloqueado", t: "Bloqueados", c: colorDe("bloqueado") }],
    agregar: edita ? { texto: "Agregar cliente" } : undefined,
    columnas: [
      { id: "estado", t: "Estado", tipo: "estado", ancho: 130, edita, opciones: ops(["activo", "inactivo", "bloqueado"]), nota: "Un cliente bloqueado no admite oportunidades nuevas." },
      { id: "contacto", t: "Contacto principal", tipo: "texto" }, { id: "rut", t: "RUT", tipo: "texto", ancho: 130, edita }, { id: "razonSocial", t: "Razón social", tipo: "texto", ancho: 210, edita }, { id: "giro", t: "Giro", tipo: "texto", ancho: 190, edita },
      { id: "abiertas", t: "Oportunidades abiertas", tipo: "numero", ancho: 170, suma: true }, { id: "proyectos", t: "Proyectos", tipo: "numero", suma: true },
    ],
    filas: r.filas.map((c) => ({ id: c.id, nombre: c.nombre, grupo: c.estado, comentarios: com[c.id], celdas: { estado: c.estado, contacto: c.contacto, rut: c.rut, razonSocial: c.razon_social, giro: c.giro, abiertas: c.oportunidades, proyectos: c.proyectos } })),
  });
}
const PERDIDA: Record<string, Pedido> = { perdida: { titulo: "Cerrar como perdida", enviar: "Cerrar como perdida", campos: [{ nombre: "motivoPerdida", etiqueta: "Motivo de la pérdida", tipo: "textarea", ayuda: "Ayuda a entender qué ajustar en las próximas propuestas." }] } };
export async function tableroOportunidades(a: Actor, f: { licitacion?: boolean; estado?: string; q?: string } = {}): Promise<DatosTablero> {
  const edita = puede(a, "comercial.editar"), estado = f.estado === "abiertas" || (f.estado && f.estado in OPORTUNIDAD) ? f.estado : undefined;
  const [r, personas, clientes, com] = await Promise.all([listarOportunidades(a, { licitacion: f.licitacion, estado, porPagina: TOPE }), listarPersonas(a), opcionesClientes(a), contarComentarios(a, "oportunidad")]);
  const etapas = claves(OPORTUNIDAD);
  return conPropias(a, "oportunidad", edita, {
    id: f.licitacion ? "licitaciones" : "oportunidades", editor: "oportunidades", campoNombre: edita ? "nombre" : undefined, columnaNombre: f.licitacion ? "Licitación" : "Oportunidad", columnaGrupo: "estado", panel: true, busqueda: f.q, aviso: avisoTope(r),
    filtro: estado ? { t: estado === "abiertas" ? "Solo abiertas" : `Etapa: ${etiqueta(estado)}`, quitar: f.licitacion ? "/comercial/licitaciones" : "/comercial/oportunidades" } : undefined,
    kanban: "estado", calendario: "cierreEstimado", tarjeta: ["cliente", "neto", "responsableId", "cierreEstimado"],
    grupos: grupos(etapas, { nueva: "Nuevas", propuesta_enviada: "Propuesta enviada", ganada: "Ganadas", perdida: "Perdidas" }).map((g) => ({ ...g, agrega: edita && g.id === "nueva" && (!estado || estado === "abiertas" || estado === "nueva") })),
    agregar: edita ? { texto: f.licitacion ? "Agregar licitación" : "Agregar oportunidad", destino: { licitacion: !!f.licitacion }, elige: { etiqueta: "Cliente", opciones: gente(clientes) } } : undefined,
    columnas: [
      { id: "estado", t: "Etapa", tipo: "estado", ancho: 160, edita, opciones: ops(etapas), pide: PERDIDA, nota: "«Ganada» se alcanza al adjudicar el presupuesto aprobado, desde el detalle." },
      { id: "cliente", t: "Cliente", tipo: "enlace", ancho: 200 },
      { id: "responsableId", t: "Responsable", tipo: "persona", edita, vaciable: true, opciones: gente(personas) },
      { id: "neto", t: "Presupuesto neto", tipo: "dinero", suma: true, nota: "Neto del presupuesto aprobado o de la última versión. Es una expectativa, no un ingreso." }, { id: "version", t: "Versión", tipo: "texto", ancho: 90 },
      { id: "cierreEstimado", t: "Cierre estimado", tipo: "fecha", ancho: 140, edita, vence: true }, { ...TIPO, edita },
      ...(f.licitacion ? [] : [{ id: "esLicitacion", t: "Licitación", tipo: "si", ancho: 100, edita } satisfies Columna]),
      { id: "origen", t: "Origen", tipo: "texto", edita }, { id: "motivo", t: "Motivo de pérdida", tipo: "texto", ancho: 220 },
    ],
    filas: r.filas.map((o) => ({ id: o.id, nombre: o.nombre, grupo: o.estado, comentarios: com[o.id], cerrada: o.estado === "ganada" || o.estado === "perdida", fija: o.estado === "ganada" ? "Ya fue adjudicada: los cambios se hacen en el proyecto." : undefined, opciones: { estado: cambios("oportunidad", o.estado) },
      celdas: { cliente: { t: o.cliente, href: `/comercial/clientes?elemento=${o.cliente_id}` }, estado: o.estado, responsableId: de(o.responsable_id, o.responsable), neto: monto(o.neto, o.moneda), version: o.version ? `v${o.version}` : null, cierreEstimado: o.cierre_estimado, tipo: o.tipo, esLicitacion: o.es_licitacion, origen: o.origen, motivo: o.motivo_perdida } })),
  });
}

/* ---------- Operaciones ---------- */
const motivo = (titulo: string): Pedido => ({ titulo, enviar: "Cambiar estado", campos: [{ nombre: "motivo", etiqueta: "Motivo", tipo: "textarea" }] });
export async function tableroProyectos(a: Actor, f: { estado?: string; atrasados?: boolean; q?: string } = {}): Promise<DatosTablero> {
  const edita = puede(a, "proyectos.editar"), estado = f.estado && f.estado in PROYECTO ? f.estado : undefined;
  const [r, personas, fases, com] = await Promise.all([listarProyectos(a, { estado, atrasados: f.atrasados, porPagina: TOPE }), listarPersonas(a), fasesPorProyecto(a), contarComentarios(a, "proyecto")]);
  const porProyecto = Map.groupBy(fases, (x) => x.proyecto_id), dia = hoy();
  const dias = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);
  return conPropias(a, "proyecto", edita, {
    id: "proyectos", editor: "proyectos", columnaNombre: "Proyecto", columnaGrupo: "estado", panel: true, busqueda: f.q, aviso: avisoTope(r),
    filtro: estado || f.atrasados ? { t: [estado && etiqueta(estado), f.atrasados && "con tareas atrasadas"].filter(Boolean).join(", "), quitar: "/operaciones/proyectos" } : undefined,
    kanban: "estado", calendario: "terminoPrevisto", tarjeta: ["cliente", "faseId", "avance", "responsableId", "terminoPrevisto"],
    grupos: grupos(claves(PROYECTO), { terminado: "Terminados", congelado: "Congelados", cancelado: "Cancelados" }),
    vacio: { t: "Aún no hay proyectos", d: "Un proyecto nace al ganar una oportunidad. Si ya está en marcha, ingrésalo con «Crear»." },
    columnas: [
      { id: "estado", t: "Estado general", tipo: "estado", edita, opciones: ops(claves(PROYECTO)), pide: { congelado: motivo("Congelar proyecto"), cancelado: motivo("Cancelar proyecto"), en_desarrollo: motivo("Volver a desarrollo") } },
      { id: "cliente", t: "Cliente", tipo: puede(a, "comercial.leer") ? "enlace" : "texto", ancho: 200 },
      { id: "faseId", t: "Fase técnica", tipo: "opcion", ancho: 190, edita }, { id: "avance", t: "Avance de tareas", tipo: "avance" }, { id: "atrasadas", t: "Atrasadas", tipo: "numero", ancho: 100, suma: true },
      { ...PRIORIDAD, edita }, { id: "responsableId", t: "Responsable", tipo: "persona", edita, vaciable: true, opciones: gente(personas) },
      { id: "inicio", t: "Inicio", tipo: "fecha", edita }, { id: "terminoPrevisto", t: "Término previsto", tipo: "fecha", ancho: 140, edita, vence: true },
      { id: "dias", t: "Días transcurridos", tipo: "numero", ancho: 145, nota: "Desde el inicio hasta hoy, en proyectos en desarrollo." }, { ...TIPO, oculta: true },
    ],
    filas: r.filas.map((p) => ({ id: p.id, nombre: `${p.codigo} · ${p.nombre}`, grupo: p.estado, href: `/proyectos/${p.id}`, comentarios: com[p.id], cerrada: p.estado === "terminado" || p.estado === "cancelado",
      opciones: { estado: cambios("proyecto", p.estado), faseId: p.estado === "en_desarrollo" || p.estado === "congelado" ? (porProyecto.get(p.id) ?? []).map((x) => ({ v: x.id, t: `${x.orden}. ${x.nombre}` })) : p.fase_id ? [{ v: p.fase_id, t: p.fase! }] : [] },
      celdas: { cliente: puede(a, "comercial.leer") ? { t: p.cliente, href: `/comercial/clientes?elemento=${p.cliente_id}` } : p.cliente, estado: p.estado, faseId: p.fase_id, avance: { n: p.completadas, de: p.tareas }, atrasadas: p.atrasadas || null, prioridad: p.prioridad, responsableId: de(p.responsable_id, p.responsable), inicio: p.inicio, terminoPrevisto: p.termino_previsto, dias: p.estado === "en_desarrollo" && p.inicio && p.inicio <= dia ? dias(p.inicio, dia) : null, tipo: p.tipo } })),
  });
}
const columnasTarea = (edita: boolean, personas: { id: string; nombre: string }[]): Columna[] => [
  { id: "responsableId", t: "Responsable", tipo: "persona", edita, vaciable: true, opciones: gente(personas) },
  { id: "estado", t: "Estado", tipo: "estado", edita, opciones: ops(claves(TAREA)) }, { ...PRIORIDAD, edita },
  { id: "inicio", t: "Inicio", tipo: "fecha", edita, vaciable: true }, { id: "vence", t: "Vence", tipo: "fecha", edita, vaciable: true, vence: true },
];
const filaTarea = (x: FilaTarea, grupo: string, com: Record<string, number>, fija?: string): Fila => ({ id: x.id, nombre: x.titulo, grupo, fija, comentarios: com[x.id], cerrada: x.estado === "completada" || x.estado === "cancelada", opciones: { estado: cambios("tarea", x.estado) },
  celdas: { responsableId: de(x.responsable_id, x.responsable), estado: x.estado, prioridad: x.prioridad, inicio: x.inicio, vence: x.vence, faseId: x.fase_id, espera: x.requiere.map((r) => r.titulo).join(", ") || null } });
export async function tableroPlan(a: Actor, p: { id: string; estado: string; faseActualId: string | null }): Promise<DatosTablero> {
  const abierto = p.estado === "en_desarrollo" || p.estado === "congelado", edita = abierto && puede(a, "tareas.editar");
  const [{ fases, tareas }, personas, com] = await Promise.all([planDe(a, p.id), listarPersonas(a), contarComentarios(a, "tarea")]);
  const fija = abierto ? undefined : `El proyecto está ${etiqueta(p.estado).toLowerCase()}: reábrelo para modificar su plan.`, sueltas = tareas.some((x) => !x.padre_id && !x.fase_id);
  return conPropias(a, "tarea", edita, {
    id: "plan", editor: "tareas", campoNombre: edita ? "titulo" : undefined, columnaNombre: "Tarea", columnaGrupo: "faseId", panel: true, kanban: "estado", calendario: "vence", tarjeta: ["responsableId", "prioridad", "vence"],
    grupos: [...fases.map((f, i) => ({ id: f.id, t: `${f.orden}. ${f.nombre}${f.id === p.faseActualId ? " · fase actual" : ""}`, c: PALETA[i % PALETA.length]!, agrega: edita })), ...(sueltas || !fases.length ? [{ id: "", t: fases.length ? "Sin fase" : "Tareas", c: colorDe("pendiente"), agrega: edita }] : [])],
    agregar: edita ? { texto: "Agregar tarea", destino: { proyectoId: p.id }, sub: "Agregar subtarea", grupo: puede(a, "proyectos.editar") ? "Agregar fase" : undefined } : undefined,
    vacio: { t: "Este proyecto no tiene tareas", d: "No quedaron tareas registradas en su plan." },
    columnas: [...columnasTarea(edita, personas), ...(fases.length ? [{ id: "faseId", t: "Fase", tipo: "opcion", ancho: 180, edita, oculta: true, opciones: fases.map((f) => ({ v: f.id, t: `${f.orden}. ${f.nombre}` })) } satisfies Columna] : []), { id: "espera", t: "Depende de", tipo: "texto", ancho: 230 }],
    filas: tareas.filter((x) => !x.padre_id).map((x) => ({ ...filaTarea(x, x.fase_id ?? "", com, fija), sub: tareas.filter((s) => s.padre_id === x.id).map((s) => filaTarea(s, x.fase_id ?? "", com, fija)) })),
  });
}
/** Tareas generales de Dirección, o el trabajo asignado a quien ingresa. */
export async function tableroTareas(a: Actor, que: "generales" | "mias", f: { q?: string } = {}): Promise<DatosTablero> {
  const mias = que === "mias", edita = puede(a, "tareas.editar"), dia = hoy(), semana = sumarDias(dia, 7);
  const [r, personas, com] = await Promise.all([listarTareas(a, mias ? { mias, abiertas: true, porPagina: TOPE } : { generales: true, porPagina: TOPE }), listarPersonas(a), contarComentarios(a, "tarea")]);
  const plazo = (v: string | null) => (!v ? "sin" : v < dia ? "atrasadas" : v === dia ? "hoy" : v <= semana ? "semana" : "despues");
  return conPropias(a, "tarea", edita, {
    id: que, editor: "tareas", campoNombre: edita ? "titulo" : undefined, columnaNombre: "Tarea", panel: true, kanban: "estado", calendario: "vence", tarjeta: mias ? ["proyecto", "prioridad", "vence"] : ["responsableId", "prioridad", "vence"], busqueda: f.q, aviso: avisoTope(r),
    grupos: mias ? [{ id: "atrasadas", t: "Atrasadas", c: colorDe("vencida") }, { id: "hoy", t: "Hoy", c: colorDe("en_curso") }, { id: "semana", t: "Próximos 7 días", c: colorDe("en_estudio") }, { id: "despues", t: "Más adelante", c: colorDe("en_revision") }, { id: "sin", t: "Sin fecha", c: colorDe("pendiente") }]
      : [{ id: "abiertas", t: "Por hacer", c: colorDe("en_desarrollo"), agrega: edita }, { id: "completada", t: "Completadas", c: colorDe("completada") }, { id: "cancelada", t: "Canceladas", c: colorDe("cancelada") }],
    agregar: edita && !mias ? { texto: "Agregar tarea" } : undefined, vacio: { t: "No tienes tareas abiertas", d: "Las tareas que te asignen aparecerán aquí, ordenadas por vencimiento." },
    columnas: [...(mias ? [{ id: "proyecto", t: "Proyecto", tipo: "enlace", ancho: 230 } satisfies Columna] : []), ...columnasTarea(edita, personas).filter((c) => !mias || c.id !== "responsableId")],
    filas: r.filas.map((x) => { const y = filaTarea(x, mias ? plazo(x.vence) : x.estado === "completada" || x.estado === "cancelada" ? x.estado : "abiertas", com); return { ...y, celdas: { ...y.celdas, proyecto: x.proyecto_id ? { t: `${x.codigo} · ${x.proyecto}`, href: `/proyectos/${x.proyecto_id}` } : null } }; }),
  });
}
export async function tableroEntregables(a: Actor, p: { id: string; estado: string }): Promise<DatosTablero> {
  const abierto = p.estado === "en_desarrollo" || p.estado === "congelado", edita = abierto && puede(a, "proyectos.editar");
  const [l, com] = await Promise.all([entregablesDe(a, p.id), contarComentarios(a, "entregable")]);
  return conPropias(a, "entregable", edita, {
    id: "entregables", editor: "entregables", campoNombre: edita ? "nombre" : undefined, columnaNombre: "Entregable", columnaGrupo: "estado", panel: true, kanban: "estado", calendario: "vence", tarjeta: ["vence", "documento", "revisiones"],
    grupos: grupos(claves(ENTREGABLE), { pendiente: "Pendientes", observado: "Observados", aprobado: "Aprobados", entregado: "Entregados" }).map((g) => ({ ...g, agrega: edita && g.id === "pendiente" })),
    agregar: edita ? { texto: "Agregar entregable", destino: { proyectoId: p.id } } : undefined, vacio: { t: "Sin entregables", d: "Este proyecto no tiene documentos, planos ni modelos comprometidos." },
    columnas: [
      { id: "estado", t: "Estado", tipo: "estado", edita, opciones: ops(claves(ENTREGABLE)), nota: "Cada cambio queda como una revisión numerada.", pide: { observado: { titulo: "Registrar observaciones", enviar: "Registrar", campos: [{ nombre: "observaciones", etiqueta: "Qué debe corregirse", tipo: "textarea" }] } } },
      { id: "vence", t: "Comprometido", tipo: "fecha", edita, vence: true }, { id: "documento", t: "Documento", tipo: "texto", ancho: 220 }, { id: "revisiones", t: "Revisiones", tipo: "numero" }, { id: "ultima", t: "Última observación", tipo: "texto", ancho: 280 },
    ],
    filas: l.map((e) => ({ id: e.id, nombre: e.nombre, grupo: e.estado, comentarios: com[e.id], cerrada: e.estado === "aprobado" || e.estado === "entregado", fija: abierto ? undefined : `El proyecto está ${etiqueta(p.estado).toLowerCase()}.`, opciones: { estado: cambios("entregable", e.estado) }, celdas: { estado: e.estado, vence: e.vence, documento: e.documento, revisiones: e.revisiones.length || null, ultima: e.revisiones.find((r) => r.observaciones)?.observaciones ?? null } })),
  });
}

/* ---------- Finanzas ---------- */
const FILTRO_CUOTA: Record<string, string> = { por_cobrar: "Por cobrar", vencida: "Vencidas", parcial: "Con cobro parcial", prevista: "Previstas", cobrada: "Cobradas" };
export async function tableroCuotas(a: Actor, f: { estado?: string; q?: string } = {}): Promise<DatosTablero> {
  const edita = puede(a, "finanzas.editar"), estado = f.estado && f.estado in FILTRO_CUOTA ? f.estado : undefined;
  const [r, com] = await Promise.all([listarCuotas(a, { estado, porPagina: TOPE }), contarComentarios(a, "cuota")]);
  return conPropias(a, "cuota", edita, {
    id: "cuotas", editor: "cuotas", columnaNombre: "Cuota", panel: true, calendario: "fechaPrevista", busqueda: f.q, aviso: avisoTope(r), filtro: estado ? { t: FILTRO_CUOTA[estado]!, quitar: "/finanzas/cuotas" } : undefined,
    grupos: [{ id: "vencida", t: "Vencidas", c: colorDe("vencida") }, { id: "por_cobrar", t: "Por cobrar", c: colorDe("por_cobrar") }, { id: "cobrada", t: "Cobradas", c: colorDe("cobrada") }, { id: "anulada", t: "Anuladas", c: colorDe("anulada") }],
    vacio: { t: "No hay cuotas", d: "Nacen al ganar una oportunidad. También puedes agregarlas con «Crear»." },
    columnas: [
      { id: "proyecto", t: "Proyecto", tipo: "enlace", ancho: 120 }, { id: "cliente", t: "Cliente", tipo: "enlace", ancho: 190 },
      { id: "situacion", t: "Situación", tipo: "estado", opciones: ops(["vencida", "prevista", "parcial", "cobrada", "anulada"]), nota: "Se calcula con los cobros reales y la fecha prevista. Para cambiarla, registra un cobro desde el detalle." },
      { id: "fechaPrevista", t: "Fecha prevista", tipo: "fecha", ancho: 135, edita, vence: true, pide: { "*": { titulo: "Reprogramar cuota", enviar: "Reprogramar", campos: [{ nombre: "fechaPrevista", etiqueta: "Nueva fecha prevista", tipo: "date" }, { nombre: "motivo", etiqueta: "Motivo" }] } } },
      { id: "parte", t: "% pactado", tipo: "numero", ancho: 100, sufijo: " %" }, { id: "neto", t: "Neto pactado", tipo: "dinero", suma: true }, { id: "impuesto", t: "Impuesto", tipo: "dinero", ancho: 130, suma: true }, { id: "total", t: "Total pactado", tipo: "dinero", suma: true },
      { id: "cobrado", t: "Cobrado", tipo: "dinero", suma: true, nota: "Dinero efectivamente recibido." }, { id: "pendiente", t: "Pendiente", tipo: "dinero", suma: true },
    ],
    filas: r.filas.map((q) => ({ id: q.id, nombre: `${q.numero}. ${q.descripcion}`, grupo: q.estado === "prevista" || q.estado === "parcial" ? "por_cobrar" : q.estado, comentarios: com[q.id], cerrada: q.estado === "cobrada" || q.estado === "anulada", fija: q.estado === "cobrada" || q.estado === "anulada" ? `La cuota está ${etiqueta(q.estado).toLowerCase()}: no se reprograma.` : undefined,
      celdas: { proyecto: enlaceProyecto(q.proyecto_id, q.codigo, "/finanzas"), cliente: puede(a, "comercial.leer") ? { t: q.cliente, href: `/comercial/clientes?elemento=${q.cliente_id}` } : { t: q.cliente, href: `/proyectos/${q.proyecto_id}` }, situacion: q.estado, fechaPrevista: q.fecha_prevista, parte: q.porcentaje === null ? null : Number(q.porcentaje), neto: monto(q.neto_pactado, q.moneda), impuesto: monto(q.impuesto_pactado, q.moneda), total: monto(q.total_pactado, q.moneda), cobrado: monto(q.cobrado, q.moneda), pendiente: monto(q.pendiente, q.moneda) } })),
  });
}
const FILTRO_COBRO: Record<string, string> = { por_distribuir: "Por distribuir", sin_respaldo: "Sin respaldo adjunto", anulados: "Anulados" };
export async function tableroCobros(a: Actor, f: { situacion?: string; mes?: boolean; q?: string } = {}): Promise<DatosTablero> {
  const situacion = f.situacion && f.situacion in FILTRO_COBRO ? f.situacion : undefined, r = await listarCobros(a, { situacion, desde: f.mes ? `${hoy().slice(0, 7)}-01` : undefined, porPagina: TOPE });
  const de = (c: (typeof r.filas)[number]) => (c.anulado ? "anulado" : c.liquidacion_id ? "distribuido" : "por_distribuir");
  return conVistas(a, {
    id: "cobros", columnaNombre: "Cobro", panel: true, calendario: "fecha", busqueda: f.q, aviso: avisoTope(r), filtro: situacion || f.mes ? { t: [situacion && FILTRO_COBRO[situacion], f.mes && "Este mes"].filter(Boolean).join(", "), quitar: "/finanzas/cobros" } : undefined,
    grupos: [{ id: "por_distribuir", t: "Por distribuir", c: colorDe("por_distribuir") }, { id: "distribuido", t: "Distribuidos", c: colorDe("distribuido") }, { id: "anulado", t: "Anulados", c: colorDe("anulado") }],
    vacio: { t: "No hay cobros", d: "Aquí aparece solo el dinero efectivamente recibido. Se registra desde cada cuota." },
    columnas: [
      { id: "fecha", t: "Recibido el", tipo: "fecha" }, { id: "importe", t: "Importe", tipo: "dinero", suma: true }, { id: "proyecto", t: "Proyecto", tipo: "enlace", ancho: 120 }, { id: "cuota", t: "Cuota", tipo: "numero", ancho: 80 }, { id: "cliente", t: "Cliente", tipo: "opcion", ancho: 200 },
      { id: "origen", t: "Cuenta o medio", tipo: "texto", ancho: 200 }, { id: "situacion", t: "Distribución", tipo: "estado", opciones: [{ v: "por_distribuir", t: "Por distribuir" }, { v: "distribuido", t: "Distribuido" }, { v: "anulado", t: "Anulado" }] }, { id: "respaldo", t: "Respaldo", tipo: "si", nota: "Comprobante adjunto." }, { id: "anulacion", t: "Motivo de anulación", tipo: "texto", ancho: 220, oculta: true },
    ],
    filas: r.filas.map((c) => ({ id: c.aplicacion_id, nombre: c.referencia, grupo: de(c), cerrada: c.anulado, celdas: { fecha: c.fecha, importe: monto(c.monto, c.moneda), proyecto: enlaceProyecto(c.proyecto_id, c.codigo, "/finanzas"), cuota: c.cuota, cliente: c.cliente, origen: c.origen, situacion: de(c), respaldo: !!c.documento_id, anulacion: c.anulado_motivo } })),
  });
}
/** Como la liquidación interna de Monday: cada cobro distribuido es una fila y sus participantes, los subelementos. */
export async function tableroLiquidaciones(a: Actor, f: { pendientes?: boolean } = {}): Promise<DatosTablero> {
  const [partes, cobros] = await Promise.all([listarLiquidaciones(a, { porPagina: 2000 }), listarCobros(a, { situacion: "por_distribuir", porPagina: TOPE })]);
  const suma = (l: FilaParte[], k: "corresponde" | "liquidado") => l.reduce((s, x) => s + aUnidades(x[k]), 0n);
  const celdas = (base: string | null, m: Moneda, corresponde: bigint | null, liquidado: bigint | null, resto: Record<string, Valor>): Fila["celdas"] => ({ base: monto(base, m), corresponde: corresponde === null ? null : { m, v: aTexto(corresponde) }, liquidado: liquidado === null ? null : { m, v: aTexto(liquidado) }, pendiente: corresponde === null ? null : { m, v: aTexto(corresponde - (liquidado ?? 0n)) }, ...resto });
  const filas: Fila[] = [...Map.groupBy(partes.filas, (x) => x.liquidacion_id)].map(([id, l]) => { const [x] = l as [FilaParte], [c, p] = [suma(l, "corresponde"), suma(l, "liquidado")], situacion = p >= c ? "liquidado" : "por_liquidar";
    return { id, nombre: `${x.codigo} · cuota ${x.cuota}`, detalle: `Acuerdo v${x.acuerdo}`, grupo: situacion, cerrada: p >= c, celdas: celdas(x.base_neta, x.moneda, c, p, { proyecto: enlaceProyecto(x.proyecto_id, x.codigo, "/finanzas"), fecha: x.fecha_cobro, situacion }),
      sub: l.map((y) => ({ id: y.id, nombre: y.participante, grupo: situacion, href: `/finanzas/liquidaciones?elemento=${id}`, celdas: celdas(null, y.moneda, aUnidades(y.corresponde), aUnidades(y.liquidado), { parte: Number(y.porcentaje), situacion: aUnidades(y.liquidado) >= aUnidades(y.corresponde) ? "liquidado" : aUnidades(y.liquidado) > 0n ? "parcial" : "por_liquidar" }) })) }; });
  return conVistas(a, {
    id: "liquidaciones", columnaNombre: "Cobro distribuido", panel: true, filtro: f.pendientes ? { t: "Solo por liquidar", quitar: "/finanzas/liquidaciones" } : undefined, aviso: avisoTope(partes),
    grupos: [{ id: "por_distribuir", t: "Pendientes de distribución", c: colorDe("por_distribuir") }, { id: "por_liquidar", t: "Distribuidos, por liquidar", c: colorDe("por_liquidar") }, { id: "liquidado", t: "Liquidados", c: colorDe("liquidado") }],
    vacio: { t: "No hay liquidaciones", d: "Se generan al distribuir un cobro real según el acuerdo vigente del proyecto." },
    columnas: [
      { id: "situacion", t: "Situación", tipo: "estado", nota: "Se calcula con los pagos registrados a cada participante.", opciones: [{ v: "por_distribuir", t: "Por distribuir" }, { v: "por_liquidar", t: "Por liquidar" }, { v: "parcial", t: "Pago parcial" }, { v: "liquidado", t: "Liquidado" }].map((o) => ({ ...o, c: colorDe(o.v) })) },
      { id: "proyecto", t: "Proyecto", tipo: "enlace", ancho: 120 }, { id: "fecha", t: "Cobrado el", tipo: "fecha" }, { id: "base", t: "Neto cobrado", tipo: "dinero", suma: true }, { id: "parte", t: "Parte", tipo: "numero", ancho: 80, sufijo: " %" },
      { id: "corresponde", t: "Corresponde", tipo: "dinero", suma: true }, { id: "liquidado", t: "Liquidado", tipo: "dinero", suma: true, nota: "Pagado efectivamente a participantes." }, { id: "pendiente", t: "Pendiente", tipo: "dinero", suma: true },
    ],
    filas: [...(f.pendientes ? [] : cobros.filas.map((c): Fila => ({ id: c.aplicacion_id, nombre: `${c.codigo} · cuota ${c.cuota}`, detalle: "Neto por calcular al distribuir", grupo: "por_distribuir", celdas: celdas(null, c.moneda, null, null, { proyecto: enlaceProyecto(c.proyecto_id, c.codigo, "/finanzas"), fecha: c.fecha, situacion: "por_distribuir" }) }))), ...filas.filter((x) => !f.pendientes || x.grupo === "por_liquidar")],
  });
}
export type TipoGasto = "proyecto" | "fijo" | "rendicion";
export const NOMBRE_GASTO: Record<TipoGasto, string> = { proyecto: "Gasto de proyecto", fijo: "Gasto fijo", rendicion: "Rendición por reembolsar" };
export async function tableroGastos(a: Actor, tipo?: TipoGasto, f: { q?: string } = {}): Promise<DatosTablero> {
  const edita = puede(a, "finanzas.editar"), [r, com] = await Promise.all([listarGastos(a, { tipo, porPagina: TOPE }), contarComentarios(a, "gasto")]);
  return conPropias(a, "gasto", edita, {
    id: `gastos-${tipo ?? "todos"}`, editor: "gastos", campoNombre: edita ? "concepto" : undefined, columnaNombre: "Concepto", columnaGrupo: "estado", panel: true, kanban: "estado", calendario: "vence", tarjeta: ["monto", "proyecto", "participante", "vence"], busqueda: f.q, aviso: avisoTope(r),
    grupos: grupos(claves(GASTO), { pendiente: "Por aprobar", aprobado: "Aprobados, por pagar", pagado: "Pagados", rechazado: "Rechazados" }), vacio: { t: "No hay gastos", d: "Un gasto llega a caja solo cuando se registra su pago." },
    columnas: [
      { id: "estado", t: "Estado", tipo: "estado", ancho: 130, edita, opciones: ops(claves(GASTO)), pide: { pagado: { titulo: "Registrar pago", enviar: "Registrar pago", nota: "Registra solo pagos ya realizados: desde aquí pasan a la caja.", campos: [{ nombre: "fecha", etiqueta: "Fecha de pago", tipo: "date", valor: hoy() }, { nombre: "referencia", etiqueta: "N.º de comprobante" }] } } },
      { id: "monto", t: "Importe", tipo: "dinero", suma: true }, ...(tipo ? [] : [{ id: "tipo", t: "Tipo", tipo: "opcion", ancho: 180, opciones: Object.entries(NOMBRE_GASTO).map(([v, t]) => ({ v, t })) } satisfies Columna]),
      ...(tipo === "fijo" ? [] : [{ id: "proyecto", t: "Proyecto", tipo: "enlace", ancho: 120 }, { id: "participante", t: "Reembolsar a", tipo: "opcion", ancho: 180 }] satisfies Columna[]),
      { id: "fecha", t: "Fecha del gasto", tipo: "fecha" }, { id: "vence", t: "Vence", tipo: "fecha", edita, vence: true }, { id: "pagado", t: "Pagado el", tipo: "fecha" }, { id: "referencia", t: "Comprobante", tipo: "texto" },
    ],
    filas: r.filas.map((g) => ({ id: g.id, nombre: g.concepto, grupo: g.estado, comentarios: com[g.id], cerrada: g.estado === "pagado" || g.estado === "rechazado", fija: g.estado === "pagado" ? "Ya está pagado: no se modifica." : undefined, opciones: { estado: cambios("gasto", g.estado) },
      celdas: { estado: g.estado, monto: monto(g.monto, g.moneda), tipo: g.tipo, proyecto: enlaceProyecto(g.proyecto_id, g.codigo), participante: g.participante, fecha: g.fecha, vence: g.vence, pagado: g.pagado_fecha, referencia: g.pagado_referencia } })),
  });
}
export async function tableroCaja(a: Actor, f: { desde: string; hasta: string }): Promise<DatosTablero> {
  const { movimientos: r } = await flujoCaja(a, { ...f, porPagina: TOPE });
  const mes = new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" }), nombre = (m: string) => { const t = mes.format(new Date(`${m}-01T00:00:00Z`)); return t[0]!.toUpperCase() + t.slice(1); };
  return conVistas(a, {
    id: "caja", columnaNombre: "Movimiento", aviso: avisoTope(r), vacio: { t: "Sin movimientos efectivos en este período", d: "La caja se arma con cobros, liquidaciones y gastos ya efectuados." },
    grupos: [...new Set(r.filas.map((m) => m.fecha.slice(0, 7)))].map((m, i) => ({ id: m, t: nombre(m), c: PALETA[i % PALETA.length]! })),
    columnas: [{ id: "origen", t: "Origen", tipo: "estado", ancho: 130, opciones: [{ v: "cobro", t: "Cobro" }, { v: "liquidacion", t: "Liquidación" }, { v: "gasto", t: "Gasto" }] }, { id: "fecha", t: "Fecha", tipo: "fecha" }, { id: "ingreso", t: "Ingreso", tipo: "dinero", suma: true }, { id: "egreso", t: "Egreso", tipo: "dinero", suma: true }, { id: "neto", t: "Diferencia", tipo: "dinero", suma: true }, { id: "referencia", t: "Comprobante", tipo: "texto" }, { id: "proyecto", t: "Proyecto", tipo: "enlace", ancho: 120 }],
    filas: r.filas.map((m) => { const u = aUnidades(m.importe); return { id: `${m.origen}:${m.id}`, nombre: m.detalle, grupo: m.fecha.slice(0, 7), celdas: { origen: m.origen, fecha: m.fecha, ingreso: u > 0n ? monto(m.importe, m.moneda) : null, egreso: u < 0n ? { m: m.moneda, v: aTexto(-u) } : null, neto: monto(m.importe, m.moneda), referencia: m.referencia, proyecto: enlaceProyecto(m.proyecto_id, m.codigo) } }; }),
  });
}

/* ---------- Documentos ---------- */
export async function tableroDocumentos(a: Actor, f: { q?: string } = {}): Promise<DatosTablero> {
  const r = await listarDocumentos(a, { porPagina: TOPE });
  const plural: Record<string, string> = { documento: "Documentos", plano: "Planos", modelo: "Modelos BIM", contrato: "Contratos", presupuesto: "Presupuestos", respaldo: "Respaldos", otro: "Otros" };
  const tam = (b: string | null) => { const n = Number(b ?? 0); return n < 1024 ? `${n} B` : n < 1_048_576 ? `${Math.round(n / 1024)} KB` : `${(n / 1_048_576).toFixed(1).replace(".", ",")} MB`; };
  return conVistas(a, {
    id: "documentos", columnaNombre: "Documento", busqueda: f.q, aviso: avisoTope(r), vacio: { t: "Sin documentos", d: "Se suben desde cada proyecto u oportunidad." },
    grupos: Object.entries(plural).map(([id, t], i) => ({ id, t, c: PALETA[i % PALETA.length]! })),
    columnas: [{ id: "origen", t: "Pertenece a", tipo: "enlace", ancho: 230 }, { id: "version", t: "Versión", tipo: "texto", ancho: 90 }, { id: "archivo", t: "Archivo", tipo: "texto", ancho: 230 }, { id: "peso", t: "Tamaño", tipo: "texto", ancho: 100 }, { id: "fecha", t: "Actualizado", tipo: "fecha" }, { id: "autor", t: "Autor", tipo: "opcion", ancho: 170 }, { id: "ambito", t: "Acceso", tipo: "opcion", ancho: 150, opciones: [{ v: "proyecto", t: "Equipo del proyecto" }, { v: "comercial", t: "Comercial" }, { v: "finanzas", t: "Solo Finanzas" }] }],
    filas: r.filas.map((d) => ({ id: d.id, nombre: d.titulo, grupo: d.categoria in plural ? d.categoria : "otro", externo: true, href: d.enlace ?? `/api/documentos/${d.version_id}`, celdas: { origen: d.proyecto_id ? { t: d.codigo!, href: `/proyectos/${d.proyecto_id}/documentos` } : { t: d.oportunidad ?? "", href: `/comercial/oportunidades?elemento=${d.oportunidad_id}` }, version: d.version ? `v${d.version}` : null, archivo: d.enlace ? "Enlace externo" : d.nombre_archivo, peso: d.enlace ? null : tam(d.bytes), fecha: new Date(d.fecha).toLocaleDateString("en-CA", { timeZone: "America/Santiago" }), autor: d.autor, ambito: d.ambito } })),
  });
}
