"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { type ContenidoVista, TABLEROS } from "@/dominio/vistas";
import type { Vista } from "@/modulos/vistas";
import { Campo, DialogoAbierto, Formulario, Marca, sinRespuesta, useAvisar } from "@/ui/cliente";
import { crearVista, editarVista, eliminarVista, guardarVista } from "@/web/acciones/vistas";
import { Flotante } from "./celdas";
import type { DatosTablero } from "./tipos";

/** Dirección del tablero con una vista. Conserva el período; lo demás lo decide la vista. */
export function useRutaVista() {
  const ruta = usePathname(), p = useSearchParams();
  return useCallback((id: string | null) => { const q = new URLSearchParams([...p].filter(([k]) => k === "desde" || k === "hasta")); if (id) q.set("v", id); return q.size ? `${ruta}?${q}` : ruta; }, [ruta, p]);
}

interface Props { datos: DatosTablero; vista?: Vista; cambiada: boolean; actual: () => ContenidoVista; descartar: () => void }
export function MenuVistas({ datos, vista, cambiada, actual, descartar }: Props) {
  const [ancla, setAncla] = useState<DOMRect | null>(null), [dialogo, setDialogo] = useState<"nueva" | "editar" | "eliminar" | null>(null);
  const [ocupado, iniciar] = useTransition(), router = useRouter(), avisar = useAvisar(), rutaDe = useRutaVista();
  const { lista, comparte } = datos.vistas, puede = !!vista && (!vista.equipo || comparte), donde = TABLEROS[datos.id].nombre;
  const ir = (id: string | null) => { setAncla(null); router.push(rutaDe(id), { scroll: false }); };
  const abrir = (d: typeof dialogo) => { setAncla(null); setDialogo(d); };
  const cerrar = () => setDialogo(null);
  const guardar = () => iniciar(async () => {
    try { const r = await guardarVista(vista!.id, vista!.version, actual()); avisar(r.ok ? r.mensaje! : r.error, !r.ok); }
    catch (e) { avisar(sinRespuesta(e, "No hubo respuesta del servidor. La vista no se guardó."), true); }
  });
  const copiar = () => { setAncla(null); navigator.clipboard.writeText(`${location.origin}${rutaDe(vista!.id)}`).then(() => avisar("Enlace copiado. Funciona para quien tenga acceso a este tablero."), () => avisar("El navegador no permitió copiar. Usa la dirección de la barra.", true)); };
  const boton = (v: Vista) => <button key={v.id} type="button" aria-pressed={v.id === vista?.id} onClick={() => ir(v.id)}>{v.nombre}</button>;
  const equipo = lista.filter((v) => v.equipo), mias = lista.filter((v) => !v.equipo);
  return <>
    <button type="button" className="tb-boton tb-vista" data-activo={!!vista} aria-haspopup="dialog" onClick={(e) => setAncla(e.currentTarget.getBoundingClientRect())}><span>{vista ? vista.nombre : "Vistas"}</span><i aria-hidden="true">▾</i></button>
    {vista && cambiada && <span className="tb-cambios">{puede && <button type="button" className="boton chico" disabled={ocupado} onClick={guardar}>{ocupado ? "Guardando…" : "Guardar cambios"}</button>}<button type="button" className="boton texto chico" onClick={descartar}>Descartar</button></span>}
    {ancla && <Flotante ancla={ancla} cerrar={() => setAncla(null)} etiqueta="Vistas de este tablero"><div className="flo-lista">
      <button type="button" aria-pressed={!vista} onClick={() => ir(null)}>Tablero completo</button>
      {equipo.length > 0 && <><h3>Del equipo</h3>{equipo.map(boton)}</>}
      {mias.length > 0 && <><h3>Solo para mí</h3>{mias.map(boton)}</>}
      {!lista.length && <p className="minimo">Una vista guarda los filtros, el orden y las columnas que elegiste.</p>}
      <hr /><button type="button" className="quitar" onClick={() => abrir("nueva")}>+ Guardar como vista nueva</button>
      {vista?.equipo && <button type="button" onClick={copiar}>Copiar enlace</button>}
      {puede && <><button type="button" onClick={() => abrir("editar")}>{vista.equipo || !comparte ? "Cambiar nombre" : "Cambiar nombre o compartir"}</button><button type="button" onClick={() => abrir("eliminar")}>Eliminar vista</button></>}
    </div></Flotante>}
    {dialogo === "nueva" && <DialogoAbierto titulo="Guardar como vista nueva" cerrar={cerrar}><Formulario enviar="Guardar vista" accion={async (f) => { const r = await crearVista(datos.id, actual(), f); return r.ok ? { ...r, ir: rutaDe(r.ir!) } : r; }}>
      <p className="tenue">Guarda la búsqueda, los filtros, el orden, los grupos y las columnas que ves ahora.</p>
      <Campo nombre="nombre" etiqueta="Nombre" placeholder="Por ejemplo: Urgentes de la semana" />
      {comparte && <><Marca nombre="equipo">Compartir con el equipo</Marca><p className="minimo">La verá, con su nombre y sus filtros, cualquier persona con acceso a {donde}. Cada una ve solo los registros que le corresponden.</p></>}
    </Formulario></DialogoAbierto>}
    {dialogo === "editar" && <DialogoAbierto titulo={`Vista «${vista!.nombre}»`} cerrar={cerrar}><Formulario enviar="Guardar" accion={editarVista.bind(null, vista!.id)} limpiar={false}>
      <Campo nombre="nombre" etiqueta="Nombre" valor={vista!.nombre} />
      {comparte && !vista!.equipo && <><Marca nombre="equipo">Compartir con el equipo</Marca><p className="minimo">Después no podrá volver a ser solo tuya.</p></>}
    </Formulario></DialogoAbierto>}
    {dialogo === "eliminar" && <DialogoAbierto titulo={`Eliminar «${vista!.nombre}»`} cerrar={cerrar}><Formulario enviar="Eliminar vista" riesgo accion={async () => { const r = await eliminarVista(vista!.id); return r.ok ? { ...r, ir: rutaDe(null) } : r; }}>
      <p>{vista!.equipo ? "Dejará de estar disponible para todo el equipo. " : ""}Los registros del tablero no cambian.</p>
    </Formulario></DialogoAbierto>}
  </>;
}
