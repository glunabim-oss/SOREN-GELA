import { listarCuotas } from "@/modulos/finanzas";
import { Encabezado, entero, Filtros, Paginacion, uno, type Params } from "@/ui/base";
import { TablaCuotas } from "@/ui/finanzas";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Cuotas" };
export default async function Cuotas({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer");
  const p = await searchParams;
  const r = await listarCuotas(actor, { q: uno(p, "q"), estado: uno(p, "estado"), moneda: uno(p, "moneda"), pagina: entero(p) });
  return <><Encabezado titulo="Cuotas pactadas" descripcion="Lo que cada cliente se comprometió a pagar. Una cuota prevista no es un ingreso." />
    <Filtros ruta="/finanzas/cuotas" params={p} busca="Buscar por proyecto o cliente" selectores={[{ nombre: "estado", etiqueta: "Situación", todos: "Todas las situaciones", opciones: [{ v: "por_cobrar", t: "Por cobrar" }, { v: "vencida", t: "Vencidas" }, { v: "parcial", t: "Con cobro parcial" }, { v: "prevista", t: "Previstas" }, { v: "cobrada", t: "Cobradas" }] }, { nombre: "moneda", etiqueta: "Moneda", todos: "Todas las monedas", opciones: ["CLP", "UF", "USD"].map((m) => ({ v: m, t: m })) }]} />
    <TablaCuotas actor={actor} filas={r.filas} conProyecto /><Paginacion p={r} ruta="/finanzas/cuotas" params={p} /></>;
}
