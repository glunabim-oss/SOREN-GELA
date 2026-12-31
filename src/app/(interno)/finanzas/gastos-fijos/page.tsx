import { PaginaGastos } from "@/ui/gastos";
import type { Params } from "@/ui/base";
export const metadata = { title: "Gastos fijos" };
export default function Gastos({ searchParams }: { searchParams: Promise<Params> }) { return <PaginaGastos tipo="fijo" titulo="Gastos fijos" descripcion="Compromisos permanentes de la empresa." boton="Nuevo gasto fijo" searchParams={searchParams} />; }
