import type { Permiso } from "./permisos";

/** Tableros que admiten vistas guardadas. Ver una vista exige lo mismo que ver su tablero. */
export const TABLEROS = {
  clientes: { nombre: "Cartera de clientes", leer: "comercial.leer", editar: "comercial.editar" },
  oportunidades: { nombre: "Leads y oportunidades", leer: "comercial.leer", editar: "comercial.editar" },
  licitaciones: { nombre: "Licitaciones", leer: "comercial.leer", editar: "comercial.editar" },
  proyectos: { nombre: "Master de proyectos", leer: "proyectos.leer", editar: "proyectos.editar" },
  plan: { nombre: "el plan de trabajo de todos los proyectos", leer: "proyectos.leer", editar: "proyectos.editar" },
  entregables: { nombre: "los entregables de todos los proyectos", leer: "proyectos.leer", editar: "proyectos.editar" },
  generales: { nombre: "Tareas generales", leer: "direccion.leer", editar: "tareas.editar" },
  mias: { nombre: "Mi trabajo", leer: "proyectos.leer", editar: "tareas.editar" },
  cuotas: { nombre: "Pagos de clientes", leer: "finanzas.leer", editar: "finanzas.editar" },
  cobros: { nombre: "Cobros reales", leer: "finanzas.leer", editar: "finanzas.editar" },
  liquidaciones: { nombre: "Liquidación interna", leer: "finanzas.leer", editar: "finanzas.editar" },
  "gastos-todos": { nombre: "Todos los gastos", leer: "finanzas.leer", editar: "finanzas.editar" },
  "gastos-proyecto": { nombre: "Gastos de proyecto", leer: "finanzas.leer", editar: "finanzas.editar" },
  "gastos-fijo": { nombre: "Gastos fijos", leer: "finanzas.leer", editar: "finanzas.editar" },
  "gastos-rendicion": { nombre: "Rendiciones y reembolsos", leer: "finanzas.leer", editar: "finanzas.editar" },
  caja: { nombre: "Flujo de caja", leer: "finanzas.leer", editar: "finanzas.editar" },
  documentos: { nombre: "Documentos", leer: "proyectos.leer", editar: "documentos.editar" },
} as const satisfies Record<string, { nombre: string; leer: Permiso; editar: Permiso }>;
export type IdTablero = keyof typeof TABLEROS;
export const LISTA_TABLEROS = Object.keys(TABLEROS) as [IdTablero, ...IdTablero[]];
export const MAX_VISTAS = 30;

export const FORMAS = ["tabla", "tablero", "calendario"] as const;
export type Forma = (typeof FORMAS)[number];
/** Cómo se mira un tablero. No contiene registros: solo qué se muestra y en qué orden. */
export interface ContenidoVista {
  forma: Forma; busqueda: string;
  /** Por columna, los valores que se muestran. */
  filtros: Record<string, string[]>;
  orden: { col: string; desc: boolean } | null;
  agrupar: string | null;
  ocultas: string[];
}
/** Reemplaza un valor que la persona no puede ver en sus filas: el filtro sigue acotando, sin revelar cuál era. */
export const VALOR_OCULTO = "(oculto)";

/** Compara dos vistas sin que importe en qué orden se eligió cada cosa, ni lo que apunta a columnas que ya no están. */
export function firmaVista(c: ContenidoVista, columnas: ReadonlySet<string>): string {
  const hay = (id: string) => columnas.has(id) || id === "nombre";
  return JSON.stringify([c.forma, c.busqueda.trim(), Object.entries(c.filtros).filter(([k, v]) => v.length && hay(k)).map(([k, v]) => [k, [...v].sort()] as const).sort(([a], [b]) => (a < b ? -1 : 1)),
    c.orden && hay(c.orden.col) ? [c.orden.col, c.orden.desc] : null, c.agrupar && hay(c.agrupar) ? c.agrupar : null, c.ocultas.filter(hay).sort()]);
}
/** Si la vista filtraba por una columna que ya no está, muestra más filas de las previstas: hay que decirlo. */
export const filtroPerdido = (c: ContenidoVista, columnas: ReadonlySet<string>) => Object.entries(c.filtros).some(([k, v]) => v.length && !columnas.has(k));
