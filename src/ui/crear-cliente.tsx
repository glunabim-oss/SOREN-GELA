"use client";
import { useState } from "react";
import type { Moneda } from "@/dominio/dinero";
import { Campo, MonedaCobro } from "./cliente";

interface CuotaElegible { id: string; proyectoId: string; texto: string; moneda: Moneda; pendiente: string; sugerido: string }
/** Elegir la cuota define la moneda, el saldo y a qué proyecto va el respaldo. */
export function ElegirCuota({ cuotas, inicial, dia }: { cuotas: CuotaElegible[]; inicial?: string; dia: string }) {
  const [id, setId] = useState(cuotas.some((c) => c.id === inicial) ? inicial! : ""), c = cuotas.find((x) => x.id === id);
  return <><div className="campo"><label htmlFor="cuota-pago">Cuota</label><select id="cuota-pago" name="cuotaId" value={id} onChange={(e) => setId(e.target.value)}><option value="">Elige qué cuota se pagó</option>{cuotas.map((x) => <option key={x.id} value={x.id}>{x.texto}</option>)}</select></div>
    {c && <><input type="hidden" name="$proyecto" value={c.proyectoId} /><p className="tenue">Quedan <b className="fuerte">{c.pendiente}</b> por cobrar de esta cuota.</p>
      <div className="par" key={c.id}><Campo nombre="fecha" etiqueta="Fecha de recepción" tipo="date" valor={dia} /><MonedaCobro cuota={c.moneda} /><Campo nombre="monto" etiqueta="Importe recibido" modo="decimal" valor={c.sugerido} /></div>
      <div className="par"><Campo nombre="origen" etiqueta="Cuenta o medio" placeholder="Ej.: transferencia Banco Estado" /><Campo nombre="referencia" etiqueta="N.º de comprobante" /></div>
      <Campo nombre="archivo" etiqueta="Respaldo" tipo="file" ayuda="Cartola o comprobante. Solo lo verá quien tenga acceso a Finanzas." /></>}</>;
}
export function ElegirParte({ partes, inicial, dia }: { partes: { id: string; participanteId: string; texto: string; moneda: Moneda; pendiente: string; sugerido: string }[]; inicial?: string; dia: string }) {
  const [id, setId] = useState(partes.find((p) => p.id === inicial || p.participanteId === inicial)?.id ?? ""), p = partes.find((x) => x.id === id);
  return <><div className="campo"><label htmlFor="parte-pago">Participante y cobro</label><select id="parte-pago" name="$parte" value={id} onChange={(e) => setId(e.target.value)}><option value="">Elige a quién se pagó</option>{partes.map((x) => <option key={x.id} value={x.id}>{x.texto}</option>)}</select></div>
    {p && <><p className="tenue">Le corresponden <b className="fuerte">{p.pendiente}</b> todavía sin pagar.</p><div className="par" key={p.id}><Campo nombre="fecha" etiqueta="Fecha" tipo="date" valor={dia} /><Campo nombre="monto" etiqueta={`Importe en ${p.moneda}`} modo="decimal" valor={p.sugerido} /></div><Campo nombre="referencia" etiqueta="N.º de comprobante" /></>}</>;
}
