import { hoy } from "@/dominio/fechas";
import { listarCobros } from "@/modulos/finanzas";
import { Encabezado, entero, Filtros, Paginacion, uno, type Params } from "@/ui/base";
import { TablaCobros } from "@/ui/finanzas";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Cobros" };
export default async function Cobros({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer");
  const p = await searchParams;
  const r = await listarCobros(actor, { q: uno(p, "q"), situacion: uno(p, "situacion"), desde: uno(p, "periodo") === "mes" ? `${hoy().slice(0, 7)}-01` : undefined, pagina: entero(p) });
  return <><Encabezado titulo="Cobros reales" descripcion="Dinero efectivamente recibido. Se registra desde cada cuota, con fecha, origen y comprobante." />
    <Filtros ruta="/finanzas/cobros" params={p} busca="Buscar por proyecto, cliente o comprobante" selectores={[{ nombre: "situacion", etiqueta: "Situación", todos: "Todos los cobros", opciones: [{ v: "por_distribuir", t: "Por distribuir" }, { v: "sin_respaldo", t: "Sin respaldo adjunto" }, { v: "anulados", t: "Anulados" }] }, { nombre: "periodo", etiqueta: "Período", todos: "Cualquier fecha", opciones: [{ v: "mes", t: "Este mes" }] }]} />
    <TablaCobros actor={actor} filas={r.filas} conProyecto /><Paginacion p={r} ruta="/finanzas/cobros" params={p} /></>;
}
