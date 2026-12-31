import Link from "next/link";
import { contactosDe, listarOportunidades, obtenerCliente } from "@/modulos/comercial";
import { puede } from "@/modulos/nucleo";
import { listarProyectos } from "@/modulos/operaciones";
import { Encabezado, Estado, Seccion, Tabla, Vacio } from "@/ui/base";
import { Campo, Dialogo, Formulario } from "@/ui/cliente";
import { CamposCliente, NuevaOportunidad } from "@/ui/comercial";
import { crearContacto, editarCliente } from "@/web/acciones/comercial";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Cliente" };
export default async function Cliente({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("comercial.leer");
  const { id } = await params;
  const c = await oNoEncontrado(obtenerCliente(actor, id));
  const [contactos, ops, proyectos] = await Promise.all([contactosDe(actor, id), listarOportunidades(actor, { clienteId: id, porPagina: 50 }), listarProyectos(actor, { clienteId: id, porPagina: 50 })]);
  const edita = puede(actor, "comercial.editar");
  return <><Encabezado migas={[{ ruta: "/comercial/clientes", texto: "Clientes" }]} titulo={c.nombre} descripcion={<Estado v={c.estado} />}>{edita && <><Dialogo boton="Editar cliente"><Formulario accion={editarCliente.bind(null, id)} limpiar={false}><CamposCliente c={c} /></Formulario></Dialogo>{c.estado !== "bloqueado" && <NuevaOportunidad actor={actor} clienteId={id} />}</>}</Encabezado>
    <div className="columnas"><div className="pila-g">
      <Seccion titulo="Oportunidades"><Tabla filas={ops.filas} vacio={<Vacio titulo="Sin oportunidades" />} columnas={[{ t: "Oportunidad", v: (o) => <Link className="titulo" href={`/comercial/oportunidades/${o.id}`}>{o.nombre}</Link> }, { t: "Estado", v: (o) => <Estado v={o.estado} /> }]} /></Seccion>
      <Seccion titulo="Proyectos"><Tabla filas={proyectos.filas} vacio={<Vacio titulo="Sin proyectos">Nacen al adjudicar un presupuesto aprobado.</Vacio>} columnas={[{ t: "Proyecto", v: (p) => <Link className="titulo" href={`/proyectos/${p.id}`}>{p.codigo} · {p.nombre}</Link> }, { t: "Estado", v: (p) => <Estado v={p.estado} /> }]} /></Seccion>
    </div><div className="pila-g">
      <Seccion titulo="Contactos" accion={edita && <Dialogo boton="Agregar contacto" clase="boton chico"><Formulario accion={crearContacto.bind(null, id)} enviar="Agregar"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="cargo" etiqueta="Cargo" /><div className="par"><Campo nombre="correo" etiqueta="Correo" tipo="email" /><Campo nombre="telefono" etiqueta="Teléfono" /></div></Formulario></Dialogo>}>
        {contactos.length ? <ul className="lista">{contactos.map((x) => <li key={x.id}><b className="fuerte">{x.nombre}</b><span className="menor tenue">{[x.cargo, x.correo, x.telefono].filter(Boolean).join(" · ")}</span></li>)}</ul> : <p className="tenue">Sin contactos registrados.</p>}</Seccion>
      <Seccion titulo="Datos"><dl className="datos">{[["Razón social", c.razonSocial], ["RUT", c.rut], ["Giro", c.giro], ["Dirección", c.direccion], ["Notas", c.notas]].map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v || <span className="tenue">Sin registrar</span>}</dd></div>)}</dl></Seccion>
    </div></div></>;
}
