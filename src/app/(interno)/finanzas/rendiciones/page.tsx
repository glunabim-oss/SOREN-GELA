import { PaginaGastos } from "@/ui/gastos";
import type { Params } from "@/ui/base";
export const metadata = { title: "Rendiciones y reembolsos" };
export default function Gastos({ searchParams }: { searchParams: Promise<Params> }) { return <PaginaGastos tipo="rendicion" titulo="Rendiciones y reembolsos" descripcion="Gastos que alguien pagó y la empresa debe reembolsar." boton="Nueva rendición" searchParams={searchParams} />; }
