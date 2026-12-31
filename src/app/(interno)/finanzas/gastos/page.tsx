import { PaginaGastos } from "@/ui/gastos";
import type { Params } from "@/ui/base";
export const metadata = { title: "Todos los gastos" };
export default function Gastos({ searchParams }: { searchParams: Promise<Params> }) { return <PaginaGastos titulo="Todos los gastos" descripcion="Gastos de proyecto, fijos y rendiciones. Llegan a caja solo cuando se registra su pago." boton="Registrar gasto" searchParams={searchParams} />; }
