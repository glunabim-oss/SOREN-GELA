import Link from "next/link";
import { listarClientes } from "@/modulos/comercial";
import { puede } from "@/modulos/nucleo";
import { Encabezado, entero, Estado, Filtros, opciones, Paginacion, Tabla, uno, Vacio, type Params } from "@/ui/base";
import { Dialogo, Formulario } from "@/ui/cliente";
import { CamposCliente } from "@/ui/comercial";
import { crearCliente } from "@/web/acciones/comercial";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Clientes" };
export default async function Clientes({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("comercial.leer");
  const p = await searchParams;
  const r = await listarClientes(actor, { q: uno(p, "q"), estado: uno(p, "estado"), orden: uno(p, "orden"), pagina: entero(p) });
  return <><Encabezado titulo="Cartera de clientes">{puede(actor, "comercial.editar") && <Dialogo boton="Nuevo cliente" clase="boton principal"><Formulario accion={crearCliente} enviar="Crear cliente"><CamposCliente /></Formulario></Dialogo>}</Encabezado>
    <Filtros ruta="/comercial/clientes" params={p} busca="Buscar por nombre o RUT" selectores={[{ nombre: "estado", etiqueta: "Estado", todos: "Todos los estados", opciones: opciones(["activo", "inactivo", "bloqueado"]) }, { nombre: "orden", etiqueta: "Orden", todos: "Por nombre", opciones: [{ v: "recientes", t: "Más recientes" }] }]} />
    <Tabla filas={r.filas} vacio={<Vacio titulo="No hay clientes que mostrar">Crea el primero o ajusta los filtros.</Vacio>} columnas={[{ t: "Cliente", v: (c) => <><Link className="titulo" href={`/comercial/clientes/${c.id}`}>{c.nombre}</Link>{c.rut && <div className="minimo">{c.rut}</div>}</> }, { t: "Contacto", v: (c) => c.contacto ?? <span className="tenue">Sin contacto</span> }, { t: "Oportunidades abiertas", num: true, v: (c) => c.oportunidades }, { t: "Proyectos", num: true, v: (c) => c.proyectos }, { t: "Estado", v: (c) => <Estado v={c.estado} /> }]} />
    <Paginacion p={r} ruta="/comercial/clientes" params={p} /></>;
}
