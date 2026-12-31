import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { type ColorEtiqueta, COLORES_ETIQUETA, leerEnlace, LISTA_TIPOS, MAX_COLUMNAS, MAX_ETIQUETAS, mismoNombre, pareceDineroReal, REGISTROS_COLUMNA, type RegistroColumna, type TipoColumna, TIPOS_COLUMNA } from "@/dominio/columnas";
import { aUnidades, leerNumeroLocal } from "@/dominio/dinero";
import { ErrorNegocio, ErrorNoEncontrado, ErrorValidacion } from "@/dominio/errores";
import { formatearFecha } from "@/dominio/fechas";
import type { Permiso } from "@/dominio/permisos";
import { campoDe, verRegistro } from "./elementos";
import { type Actor, auditar, diferencias, exigir, exigirUsuarioDeOrg, filas, puede, validar, zFecha, zId, zTexto, zTextoOpcional } from "./nucleo";
import { exigirAccesoTarea, exigirPlanAbierto } from "./operaciones";

/** Quién ve y quién modifica cada registro: lo mismo vale para sus columnas propias. */
const ACCESO: Record<RegistroColumna, { leer: Permiso; editar: Permiso }> = {
  cliente: { leer: "comercial.leer", editar: "comercial.editar" }, oportunidad: { leer: "comercial.leer", editar: "comercial.editar" },
  proyecto: { leer: "proyectos.leer", editar: "proyectos.editar" }, entregable: { leer: "proyectos.leer", editar: "proyectos.editar" }, tarea: { leer: "proyectos.leer", editar: "tareas.editar" },
  cuota: { leer: "finanzas.leer", editar: "finanzas.editar" }, gasto: { leer: "finanzas.leer", editar: "finanzas.editar" },
};
const PLURAL: Record<RegistroColumna, string> = { cliente: "clientes", oportunidad: "oportunidades", proyecto: "proyectos", tarea: "tareas", entregable: "entregables", cuota: "cuotas", gasto: "gastos" };
function acceso(r: string) {
  if (!(REGISTROS_COLUMNA as readonly string[]).includes(r)) throw new ErrorNoEncontrado("El tablero");
  return ACCESO[r as RegistroColumna];
}
export const puedeAdministrar = (a: Actor, r: RegistroColumna) => puede(a, "tableros.columnas") && puede(a, ACCESO[r].editar);

const zEtiquetas = z.array(z.object({ id: zId.optional(), t: zTexto(60), c: z.enum(COLORES_ETIQUETA) })).max(MAX_ETIQUETAS, `Una columna admite hasta ${MAX_ETIQUETAS} etiquetas.`)
  .refine((l) => l.every((x, i) => !l.slice(0, i).some((y) => mismoNombre(x.t, y.t))), "Hay dos etiquetas con el mismo nombre.");
const zDatos = z.object({ titulo: zTexto(60), sufijo: zTextoOpcional(12), suma: z.boolean().default(false), opciones: zEtiquetas.default([]) });
/** Descarta lo que no corresponde al tipo y revisa lo que sí. */
function segunTipo(tipo: TipoColumna, d: z.output<typeof zDatos>) {
  if (tipo === "estado" && !d.opciones.length) throw new ErrorValidacion({ opciones: "Agrega al menos una etiqueta." });
  if (tipo === "numero" && pareceDineroReal(d.titulo)) throw new ErrorValidacion({ titulo: "Lo cobrado, pagado o liquidado se calcula con los registros reales. Usa otro nombre, por ejemplo «Monto estimado»." });
  return { titulo: d.titulo, sufijo: tipo === "numero" ? d.sufijo : null, suma: tipo === "numero" && d.suma };
}

type Fila = typeof t.columnasPropias.$inferSelect;
/** Hasta confirmar, nadie más cambia la lista de columnas de ese tipo de registro. */
async function bloquearLista(a: Actor, r: RegistroColumna) {
  await bd().execute(sql`select pg_advisory_xact_lock(hashtextextended(${`columnas:${a.organizacionId}:${r}`}, 0))`);
  return bd().select().from(t.columnasPropias).where(and(eq(t.columnasPropias.organizacionId, a.organizacionId), eq(t.columnasPropias.registro, r), isNull(t.columnasPropias.archivadaEn))).orderBy(t.columnasPropias.posicion);
}
function exigirLugar(activas: Fila[], titulo: string, salvo?: string) {
  if (activas.some((c) => c.id !== salvo && mismoNombre(c.titulo, titulo))) throw new ErrorNegocio("Ya existe una columna con ese título.", "conflicto", { titulo: "Ya existe una columna con ese título." });
  if (!salvo && activas.length >= MAX_COLUMNAS) throw new ErrorNegocio(`Este tablero ya tiene ${MAX_COLUMNAS} columnas propias. Archiva una para agregar otra.`);
}
/** La columna y las activas de su lista, ya bloqueada y con el permiso comprobado. */
async function administrada(a: Actor, id: string, archivada = false) {
  exigir(a, "tableros.columnas");
  const buscar = async () => (zId.safeParse(id).success ? await bd().select().from(t.columnasPropias).where(and(eq(t.columnasPropias.id, id), eq(t.columnasPropias.organizacionId, a.organizacionId))) : [])[0];
  const c = await buscar();
  if (!c || !puede(a, ACCESO[c.registro].leer)) throw new ErrorNoEncontrado("La columna");
  exigir(a, ACCESO[c.registro].editar);
  const activas = await bloquearLista(a, c.registro), columna = (await buscar())!;
  if (columna.archivadaEn && !archivada) throw new ErrorNoEncontrado("La columna");
  return { columna, activas };
}
const constancia = (a: Actor, c: Pick<Fila, "id" | "registro">, accion: string, resumen: string, cambios?: Record<string, unknown>) => auditar(a, { accion, entidad: "columna", entidadId: c.id, visibilidad: ACCESO[c.registro].leer, resumen, cambios });

export const crearColumna = operacion("columnas.crear", async (a: Actor, registro: string, entrada: unknown) => {
  const { editar } = acceso(registro), r = registro as RegistroColumna;
  exigir(a, "tableros.columnas", editar);
  const { tipo } = validar(z.object({ tipo: z.enum(LISTA_TIPOS) }), entrada), d = validar(zDatos, entrada), datos = segunTipo(tipo, d);
  return enTransaccion(async () => {
    const activas = await bloquearLista(a, r);
    exigirLugar(activas, d.titulo);
    const [c] = await bd().insert(t.columnasPropias).values({ ...datos, tipo, registro: r, organizacionId: a.organizacionId, posicion: (activas.at(-1)?.posicion ?? 0) + 1 }).returning();
    if (tipo === "estado") await bd().insert(t.columnaOpciones).values(d.opciones.map((o, i) => ({ columnaId: c!.id, texto: o.t, color: o.c, posicion: i })));
    await constancia(a, c!, "columna.crear", `Agregó la columna «${d.titulo}» (${TIPOS_COLUMNA[tipo].toLowerCase()}) a ${PLURAL[r]}`);
    return { id: c!.id };
  });
});
export const actualizarColumna = operacion("columnas.actualizar", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "tableros.columnas");
  const d = validar(zDatos, entrada);
  await enTransaccion(async () => {
    const { columna: c, activas } = await administrada(a, id), datos = segunTipo(c.tipo, d);
    exigirLugar(activas, d.titulo, id);
    await bd().update(t.columnasPropias).set(datos).where(eq(t.columnasPropias.id, id));
    const cambios = diferencias(c, datos);
    if (c.tipo === "estado") {
      const antes = await bd().select().from(t.columnaOpciones).where(eq(t.columnaOpciones.columnaId, id)).orderBy(t.columnaOpciones.posicion), quedan = new Set<string>();
      for (const [i, o] of d.opciones.entries()) {
        // Volver a escribir una etiqueta archivada la recupera, con los registros que la tenían.
        const previa = o.id ? antes.find((x) => x.id === o.id) : antes.find((x) => x.archivadaEn && mismoNombre(x.texto, o.t)), v = { texto: o.t, color: o.c, posicion: i, archivadaEn: null };
        if (o.id && !previa) throw new ErrorValidacion({ opciones: "Una etiqueta no pertenece a esta columna. Vuelve a abrir el formulario." });
        if (previa) { quedan.add(previa.id); await bd().update(t.columnaOpciones).set(v).where(eq(t.columnaOpciones.id, previa.id)); }
        else await bd().insert(t.columnaOpciones).values({ ...v, columnaId: id });
      }
      for (const x of antes) if (!x.archivadaEn && !quedan.has(x.id)) await bd().update(t.columnaOpciones).set({ archivadaEn: new Date() }).where(eq(t.columnaOpciones.id, x.id));
      const [v, n] = [antes.filter((x) => !x.archivadaEn).map((x) => x.texto).join(", "), d.opciones.map((x) => x.t).join(", ")];
      if (v !== n) cambios.etiquetas = { antes: v, despues: n };
    }
    await constancia(a, c, "columna.actualizar", `Modificó la columna «${d.titulo}» de ${PLURAL[c.registro]}`, cambios);
  });
});
export const moverColumna = operacion("columnas.mover", async (a: Actor, id: string, haciaLaDerecha: boolean) => {
  await enTransaccion(async () => {
    const { columna: c, activas } = await administrada(a, id), i = activas.findIndex((x) => x.id === id), otra = activas[i + (haciaLaDerecha ? 1 : -1)];
    if (!otra) return;
    await bd().update(t.columnasPropias).set({ posicion: otra.posicion }).where(eq(t.columnasPropias.id, id));
    await bd().update(t.columnasPropias).set({ posicion: activas[i]!.posicion }).where(eq(t.columnasPropias.id, otra.id));
    await constancia(a, c, "columna.mover", `Movió la columna «${c.titulo}» de ${PLURAL[c.registro]}`);
  });
});
export const archivarColumna = operacion("columnas.archivar", async (a: Actor, id: string, archivar: boolean) => {
  await enTransaccion(async () => {
    const { columna: c, activas } = await administrada(a, id, true);
    if (!!c.archivadaEn === archivar) return;
    if (!archivar) exigirLugar(activas, c.titulo);
    await bd().update(t.columnasPropias).set(archivar ? { archivadaEn: new Date() } : { archivadaEn: null, posicion: (activas.at(-1)?.posicion ?? 0) + 1 }).where(eq(t.columnasPropias.id, id));
    await constancia(a, c, archivar ? "columna.archivar" : "columna.restaurar", `${archivar ? "Archivó" : "Devolvió"} la columna «${c.titulo}» de ${PLURAL[c.registro]}`);
  });
});

export interface EtiquetaPropia { id: string; t: string; c: ColorEtiqueta; archivada: boolean }
export interface ColumnaPropia { id: string; titulo: string; tipo: TipoColumna; sufijo: string | null; suma: boolean; archivada: boolean; opciones: EtiquetaPropia[] }
/** Las columnas de un tipo de registro, incluidas las archivadas. */
export async function columnasDe(a: Actor, r: RegistroColumna) {
  exigir(a, ACCESO[r].leer);
  return filas<ColumnaPropia>(sql`select c.id, c.titulo, c.tipo, c.sufijo, c.suma, c.archivada_en is not null as archivada,
      coalesce((select json_agg(json_build_object('id', o.id, 't', o.texto, 'c', o.color, 'archivada', o.archivada_en is not null) order by o.posicion, o.id) from columna_opciones o where o.columna_id = c.id), '[]') as opciones
    from columnas_propias c where c.organizacion_id = ${a.organizacionId} and c.registro = ${r} order by c.posicion, c.creado_en`);
}
export interface ValorPropio { columna_id: string; registro_id: string; texto: string | null; numero: string | null; fecha: string | null; opcion_id: string | null; usuario_id: string | null; persona: string | null; si: boolean | null }
/** Los valores de las filas indicadas: quien llama ya comprobó que el actor puede verlas. */
export async function valoresDe(a: Actor, r: RegistroColumna, ids: string[]) {
  exigir(a, ACCESO[r].leer);
  return ids.length ? filas<ValorPropio>(sql`select v.columna_id, v.registro_id, v.texto, v.numero::text, v.fecha::text, v.opcion_id, v.usuario_id, u.nombre as persona, v.si from columna_valores v left join usuarios u on u.id = v.usuario_id
    where v.organizacion_id = ${a.organizacionId} and v.registro = ${r} and v.registro_id in (${sql.join(ids.map((x) => sql`${x}::uuid`), sql`, `)})`) : [];
}

const VACIO = { texto: null, numero: null, fecha: null, opcionId: null, usuarioId: null, si: null };
type Dato = Partial<Record<keyof typeof VACIO, unknown>>;
const TOPE_NUMERO = aUnidades("99999999999");
/** Interpreta lo escrito según el tipo. Devuelve null cuando la celda queda en blanco. */
async function interpretar(a: Actor, c: Fila, v: string | null): Promise<Dato | null> {
  const malo = (m: string) => new ErrorValidacion({ [c.id]: m }), s = v?.trim();
  if (!s) return null;
  switch (c.tipo) {
    case "texto": return { texto: validar(z.object({ [c.id]: zTexto(1000) }), { [c.id]: s })[c.id] };
    case "enlace": { const u = leerEnlace(s); if (!u || u.length > 2000) throw malo("Escribe una dirección web, por ejemplo https://ejemplo.cl/carpeta."); return { texto: u }; }
    case "numero": {
      let n: string;
      try { n = leerNumeroLocal(s); } catch { throw malo("Escribe un número, por ejemplo 1.250 o 38,5. Admite hasta 4 decimales."); }
      const u = aUnidades(n);
      if (u > TOPE_NUMERO || u < -TOPE_NUMERO) throw malo("El número es demasiado grande.");
      return { numero: n };
    }
    case "fecha": if (!zFecha.safeParse(s).success) throw malo("Indica una fecha válida."); return { fecha: s };
    case "si": return s === "si" ? { si: true } : null;
    case "persona": if (!zId.safeParse(s).success) throw malo("Selecciona a una persona de la lista."); await exigirUsuarioDeOrg(a, s, c.id); return { usuarioId: s };
    case "estado": {
      const [o] = zId.safeParse(s).success ? await bd().select().from(t.columnaOpciones).where(and(eq(t.columnaOpciones.id, s), eq(t.columnaOpciones.columnaId, c.id), isNull(t.columnaOpciones.archivadaEn))) : [];
      if (!o) throw malo("Esa etiqueta ya no está disponible.");
      return { opcionId: o.id };
    }
  }
}
/** Cómo se lee un valor guardado, para la auditoría. */
const leido = async (columnaId: string, registroId: string) => (await filas<{ v: string }>(sql`select coalesce(o.texto, u.nombre, v.texto, v.numero::text, v.fecha::text, 'Sí') as v from columna_valores v
  left join columna_opciones o on o.id = v.opcion_id left join usuarios u on u.id = v.usuario_id where v.columna_id = ${columnaId} and v.registro_id = ${registroId}`))[0]?.v ?? null;
const comoTexto = (tipo: TipoColumna, v: string | null) => (v === null ? null : tipo === "fecha" ? formatearFecha(v) : tipo === "numero" ? v.replace(/\.?0+$/, "").replace(".", ",") : v);

export const escribirValor = operacion("columnas.escribir", async (a: Actor, registro: string, id: string, columnaId: string, valor: string | null) => {
  const { editar } = acceso(registro), r = registro as RegistroColumna;
  exigir(a, editar);
  await enTransaccion(async () => {
    const x = (await verRegistro(a, r, id)) as { proyectoId?: string | null; proyecto_id?: string; responsableId?: string | null; nombre?: string; titulo?: string; concepto?: string; codigo?: string; numero?: number };
    const proyectoId = r === "proyecto" ? id : (x.proyectoId ?? x.proyecto_id ?? null);
    if (r === "tarea") await exigirAccesoTarea(a, proyectoId, x.responsableId);
    if (r === "entregable") await exigirPlanAbierto(a, proyectoId!);
    const [c] = zId.safeParse(columnaId).success ? await bd().select().from(t.columnasPropias).where(and(eq(t.columnasPropias.id, columnaId), eq(t.columnasPropias.organizacionId, a.organizacionId), eq(t.columnasPropias.registro, r), isNull(t.columnasPropias.archivadaEn))) : [];
    if (!c) throw new ErrorNoEncontrado("La columna");
    const dato = await interpretar(a, c, valor), antes = comoTexto(c.tipo, await leido(c.id, id));
    if (dato) {
      const v = { ...VACIO, ...dato } as Partial<typeof t.columnaValores.$inferInsert>;
      await bd().insert(t.columnaValores).values({ ...v, columnaId: c.id, organizacionId: a.organizacionId, registro: r, tipo: c.tipo, [campoDe(r)]: id }).onConflictDoUpdate({ target: [t.columnaValores.columnaId, t.columnaValores.registroId], set: v });
    } else await bd().delete(t.columnaValores).where(and(eq(t.columnaValores.columnaId, c.id), eq(t.columnaValores.registroId, id)));
    const despues = comoTexto(c.tipo, await leido(c.id, id));
    if (antes === despues) return;
    const de = r === "proyecto" ? x.codigo : r === "cuota" ? `la cuota ${x.numero} de ${x.codigo}` : `«${x.nombre ?? x.titulo ?? x.concepto}»`;
    await auditar(a, { accion: "columna.valor", entidad: r, entidadId: id, proyectoId, resumen: `Cambió «${c.titulo}» en ${de}`, cambios: { [c.titulo]: { antes, despues } } });
  });
});
