"use client";
import { useRef, useState } from "react";
import { COLORES_ETIQUETA, type ColorEtiqueta, LISTA_TIPOS, MAX_ETIQUETAS, TIPOS_COLUMNA, type TipoColumna } from "@/dominio/columnas";
import { Campo, DialogoAbierto, Formulario, Grupo, Marca, useFilasGuardadas } from "@/ui/cliente";
import { colorEtiqueta } from "@/ui/colores";
import { crearColumna, editarColumna } from "@/web/acciones/columnas";
import type { Columna, Propias } from "./tipos";

const AYUDA: Partial<Record<TipoColumna, string>> = {
  numero: "Para medidas y cantidades. No reemplaza los importes de presupuestos, cuotas, cobros o gastos.",
  enlace: "Una dirección web, por ejemplo una carpeta compartida.", persona: "Una persona activa de la organización.",
};
interface Etiqueta { clave: number; id?: string; t: string; c: ColorEtiqueta }
/** Las etiquetas viajan en un campo oculto, igual que las cuotas de un presupuesto. */
function EditorEtiquetas({ inicial }: { inicial: Omit<Etiqueta, "clave">[] }) {
  const n = useRef(inicial.length), [l, setL] = useState<Etiqueta[]>(inicial.map((x, i) => ({ ...x, clave: i })));
  useFilasGuardadas<Omit<Etiqueta, "clave">>("opciones", (x) => setL(x.map((o) => ({ ...o, clave: n.current++ }))));
  const cambiar = (clave: number, c: Partial<Etiqueta>) => setL((x) => x.map((o) => (o.clave === clave ? { ...o, ...c } : o)));
  return <Grupo titulo="Etiquetas" nombre="opciones">
    <div className="etiquetas">{l.map((o, i) => <div key={o.clave} style={{ "--g": colorEtiqueta(o.c) } as React.CSSProperties}>
      <input aria-label={`Etiqueta ${i + 1}`} placeholder="Nombre" maxLength={60} value={o.t} onChange={(e) => cambiar(o.clave, { t: e.target.value })} />
      <select aria-label={`Color de la etiqueta ${i + 1}`} value={o.c} onChange={(e) => cambiar(o.clave, { c: e.target.value as ColorEtiqueta })}>{COLORES_ETIQUETA.map((c) => <option key={c} value={c}>{c[0]!.toUpperCase() + c.slice(1)}</option>)}</select>
      <button type="button" className="boton texto" disabled={l.length === 1} aria-label={`Quitar la etiqueta ${i + 1}`} onClick={() => setL((x) => x.filter((y) => y.clave !== o.clave))}>✕</button>
    </div>)}</div>
    <div><button type="button" className="boton chico" disabled={l.length >= MAX_ETIQUETAS} onClick={() => setL((x) => [...x, { clave: n.current++, t: "", c: COLORES_ETIQUETA[x.length % COLORES_ETIQUETA.length]! }])}>Agregar etiqueta</button></div>
    {inicial.some((x) => x.id) && <span className="minimo">Los registros que tengan una etiqueta quitada la conservan, pero ya no se podrá elegir.</span>}
    <input type="hidden" name="opciones" value={JSON.stringify(l.map(({ clave: _, ...o }) => o))} />
  </Grupo>;
}

/** Crear o modificar una columna. El tipo se elige una sola vez: cambiarlo dejaría datos sin sentido. */
export function DialogoColumna({ propias, col, cerrar }: { propias: Propias; col?: Columna; cerrar: () => void }) {
  const [tipo, setTipo] = useState<TipoColumna>((col?.tipo as TipoColumna | undefined) ?? "texto");
  return <DialogoAbierto titulo={col ? `Columna «${col.t}»` : "Nueva columna"} cerrar={cerrar}><Formulario accion={col ? editarColumna.bind(null, col.id) : crearColumna.bind(null, propias.registro)} enviar={col ? "Guardar columna" : "Agregar columna"}>
    {!col && <p className="tenue">Aparecerá en {propias.donde}, para todas las personas con acceso.</p>}
    <Campo nombre="titulo" etiqueta="Título" valor={col?.t} />
    {col ? <p className="menor tenue">Tipo: {TIPOS_COLUMNA[tipo]}. No se puede cambiar.</p>
      : <div className="campo"><label htmlFor="tipo-columna">Tipo</label><select id="tipo-columna" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoColumna)}>{LISTA_TIPOS.map((t) => <option key={t} value={t}>{TIPOS_COLUMNA[t]}</option>)}</select>{AYUDA[tipo] && <span className="ayuda">{AYUDA[tipo]}</span>}</div>}
    {tipo === "numero" && <><Campo nombre="sufijo" etiqueta="Unidad (opcional)" valor={col?.sufijo?.trim()} placeholder="m², %, horas" /><Marca nombre="suma" marcado={col?.suma}>Mostrar la suma al pie de cada grupo</Marca></>}
    {tipo === "estado" && <EditorEtiquetas inicial={col ? (col.opciones ?? []).filter((o) => !o.fuera).map((o) => ({ id: o.v, t: o.t, c: o.color! })) : [{ t: "", c: "azul" }, { t: "", c: "verde" }]} />}
  </Formulario></DialogoAbierto>;
}
