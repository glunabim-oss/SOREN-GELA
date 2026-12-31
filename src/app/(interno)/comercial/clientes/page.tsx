import { puede } from "@/modulos/nucleo";
import { Encabezado, uno, type Params } from "@/ui/base";
import { Dialogo, Formulario } from "@/ui/cliente";
import { CamposCliente } from "@/ui/comercial";
import { EnPanel, PanelCliente } from "@/ui/paneles";
import { tableroClientes } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { crearCliente } from "@/web/acciones/comercial";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Cartera de clientes" };
export default async function Clientes({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("comercial.leer"), p = await searchParams;
  return <><Encabezado titulo="Cartera de clientes" />
    <Tablero datos={await tableroClientes(actor, { q: uno(p, "q") })} nuevo={puede(actor, "comercial.editar") && <Dialogo boton="Nuevo cliente" clase="boton principal"><Formulario accion={crearCliente} enviar="Crear cliente"><CamposCliente /></Formulario></Dialogo>} />
    <EnPanel id={uno(p, "elemento")} de={(id) => <PanelCliente actor={actor} id={id} />} /></>;
}
