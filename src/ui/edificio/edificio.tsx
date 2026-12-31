"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import type { Edificio as Datos } from "@/modulos/panorama";
import { Difuso, isometria, profundidad, v } from "./isometria";

type Area = "comercial" | "operaciones" | "finanzas" | "direccion";
/** De abajo hacia arriba: lo que entra por Comercial se construye en Operaciones, se cobra en Finanzas y se decide en Dirección. */
const ORDEN: Area[] = ["comercial", "operaciones", "finanzas", "direccion"];
const NOMBRE: Record<Area, string> = { comercial: "Comercial", operaciones: "Operaciones", finanzas: "Finanzas", direccion: "Dirección" };
const U = 28, SEP = 5.1, ANCHO = 12, FONDO = 5.8, MURO = 3, LOSA = 0.34, W = 1180, AIRE = 30;
const n = (x: number, uno: string, varios = `${uno}s`) => `${x} ${x === 1 ? uno : varios}`;
const y = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l.at(-1)}` : l[0]);

function frase(k: Area, d: Datos): { dato: ReactNode; falta?: string } {
  if (k === "comercial") { const x = d.comercial!; return { dato: x.abiertas.length ? <><b>{x.neto.length ? y(x.neto) : n(x.abiertas.length, "oportunidad", "oportunidades")}</b>{x.neto.length ? ` en ${n(x.abiertas.length, "oportunidad", "oportunidades")}` : " en curso"}, {x.porCerrar || "ninguna"} por cerrar.</> : "Sin oportunidades abiertas.", falta: x.atrasados ? `${n(x.atrasados, "seguimiento")} sin hacer` : undefined }; }
  if (k === "operaciones") { const x = d.operaciones!; return { dato: x.enObra ? <><b>{n(x.enObra, "proyecto")}</b> en desarrollo{x.pronto ? `, ${x.pronto} ${x.pronto === 1 ? "termina" : "terminan"} en 15 días` : ""}.</> : "Sin proyectos en desarrollo.", falta: x.atrasados ? `${x.atrasados} con atraso` : undefined }; }
  if (k === "finanzas") { const x = d.finanzas!; return { dato: x.proximo.length ? <><b>{y(x.proximo)}</b> por cobrar en 30 días.</> : "Sin cuotas por cobrar en 30 días.", falta: x.vencido.length ? `${y(x.vencido)} sin cobrar a tiempo` : undefined }; }
  const x = d.direccion!;
  return { dato: x.pendientes ? <><b>{n(x.pendientes, "decisión", "decisiones")}</b> {x.pendientes === 1 ? "espera" : "esperan"}{x.resuelve ? " por ti" : " respuesta"}.</> : "Nada por decidir.", falta: x.alertas ? n(x.alertas, "alerta importante", "alertas importantes") : undefined };
}

function Interior({ k, d, I, b }: { k: Area; d: Datos; I: ReturnType<typeof isometria>; b: number }) {
  const { Caja, Linea, P } = I;
  if (k === "comercial") {
    const puestos = [0, 1, 2, 3].flatMap((e) => d.comercial!.abiertas.filter((o) => o.etapa === e).sort((p, q) => q.peso - p.peso).slice(0, 3).map((o, i) => ({ e, x: 0.7 + e * 2.6 + (i % 2) * 0.5, y: [2.6, 4.2, 0.9][i]!, l: 0.6 + o.peso * 0.85 })));
    return <>{[1.4, 3.1, 4.8].map((f) => <Linea key={f} l={[[0.6, f, b], [11, f, b]]} clase="via" c="--area-comercial" />)}
      {puestos.sort(profundidad).map((o, i) => <Caja key={i} x={o.x} y={o.y} z={b} w={o.l} d={o.l} h={o.l} c={`--etapa-${o.e + 1}`} />)}
      <Caja x={11.2} y={1.7} z={b} w={0.25} d={0.3} h={2.5} c="--area-finanzas" /><Caja x={11.2} y={4} z={b} w={0.25} d={0.3} h={2.5} c="--area-finanzas" /><Caja x={11.2} y={1.7} z={b + 2.5} w={0.25} d={2.6} h={0.28} c="--area-finanzas" /></>;
  }
  if (k === "operaciones") return <>{d.operaciones!.proyectos.slice(0, 8).map((p, i, l) => ({ p, x: 0.7 + (i % 4) * 2.85, y: l.length <= 4 ? 2.7 : i < 4 ? 3.5 : 0.9 })).sort(profundidad).map(({ p, x, y: f }, i) => {
    const alto = p.fases ? 2.3 / Math.max(8, p.fases) : 0.2, niveles = p.fases ? p.hechas + 1 : 1, [cx, cy] = P(x + 0.85, f + 0.85, b + niveles * alto + 0.45);
    return <g key={i}>{Array.from({ length: niveles }, (_, z) => <Caja key={z} x={x} y={f} z={b + z * alto} w={1.7} d={1.7} h={alto * 0.84} c={!p.fases ? "--fantasma" : z === niveles - 1 ? "--cian" : "--area-operaciones"} />)}{p.atraso && <circle className="faro" cx={cx.toFixed(1)} cy={cy.toFixed(1)} r={5.5} />}</g>;
  })}</>;
  if (k === "finanzas") return <>{d.finanzas!.meses.map((m, i) => { const x = 0.8 + i * 1.85, e = 2.3; return <g key={i}>
    {m.salio > 0 && <Caja x={x} y={1.6} z={b} w={1.05} d={1.05} h={m.salio * e} c="--sale" />}{m.porSalir > 0 && <Caja x={x} y={1.6} z={b + m.salio * e} w={1.05} d={1.05} h={m.porSalir * e} c="--sale" clase="fan" />}
    {m.entro > 0 && <Caja x={x} y={3.9} z={b} w={1.05} d={1.05} h={m.entro * e} c="--area-finanzas" />}{m.porEntrar > 0 && <Caja x={x} y={3.9} z={b + m.entro * e} w={1.05} d={1.05} h={m.porEntrar * e} c="--area-finanzas" clase="fan" />}</g>; })}</>;
  return <>{[0, 1, 2, 3].map((i) => <Caja key={i} x={1.4 + i * 2.45} y={1.5} z={b} w={1.7} d={0.16} h={2.1} c={i < d.direccion!.pendientes ? "--cian" : "--fantasma"} />)}<Caja x={1.2} y={3.6} z={b} w={9.4} d={1.5} h={0.7} c="--area-direccion" clase="mesa" />{[0, 1, 2, 3].map((i) => <Caja key={i} x={2 + i * 2.35} y={4} z={b + 0.7} w={0.7} d={0.7} h={0.08} c="--area-operaciones" />)}</>;
}

export function Edificio({ datos, saludo, children }: { datos: Datos; saludo: ReactNode; children?: ReactNode }) {
  const [sobre, setSobre] = useState<Area | null>(null), [entrando, setEntrando] = useState<Area | null>(null), router = useRouter();
  const pisos = ORDEN.filter((k) => datos[k]), alto = Math.ceil((SEP * (pisos.length - 1) + MURO + 0.4 + (ANCHO + FONDO) * 0.5) * U + 34 + AIRE);
  const ox = W / 2 - (ANCHO - FONDO) * 0.433 * U, I = isometria(U, ox, 12 + AIRE + (SEP * (pisos.length - 1) + MURO + 0.4) * U), { P, Caja, Plano, Linea } = I;
  const activo = pisos.indexOf(entrando ?? sobre ?? ("" as Area));
  // Un dedo no se queda encima: solo el cursor abre el edificio.
  const apuntar = (e: PointerEvent, k: Area) => { if (e.pointerType === "mouse") setSobre(k); };
  const entrar = (e: MouseEvent, k: Area) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (entrando) return;
    if (matchMedia("(prefers-reduced-motion: reduce), (max-width: 860px)").matches) return router.push(`/${k}`);
    setEntrando(k);
    setTimeout(() => router.push(`/${k}`), 340);
  };
  const lados = pisos.map((k, i) => { const izq = i % 2 === 0, a = izq ? P(0, FONDO, i * SEP + 1.6) : P(ANCHO, 0, i * SEP + 1.6), x = izq ? a[0] - 330 : a[0] + 76; return { k, izq, a, x, y: a[1] - 58 }; });
  const foco = entrando ? P(ANCHO / 2, FONDO / 2, pisos.indexOf(entrando) * SEP + 1) : null;
  return <div className="casa-escena" data-entrando={!!entrando}>
    <div className="saludo">{saludo}</div>
    <div className="casa-plano" style={{ ...v({ "--razon": (W / alto).toFixed(4), "--w": W }), ...(foco ? { transformOrigin: `${(foco[0] / W) * 100}% ${(foco[1] / alto) * 100}%` } : {}) }}>
      <svg viewBox={`0 0 ${W} ${alto}`} aria-hidden="true"><Difuso id="sombra-casa" />
        <Plano l={[[-0.6, -0.2, -0.5], [13, -0.2, -0.5], [13, 6.8, -0.5], [-0.6, 6.8, -0.5]]} clase="sombra-suelo casa-sombra" />
        {pisos.map((k, i) => { const c = `--area-${k}`, b = i * SEP + LOSA; return <g key={k} className="piso" data-tenue={activo >= 0 && activo !== i} style={activo >= 0 && i > activo ? { transform: "translateY(-34px)" } : undefined} onPointerEnter={(e) => apuntar(e, k)} onPointerLeave={() => setSobre(null)} onClick={(e) => entrar(e, k)}><g className="cae" style={{ animationDelay: `${i * 0.11}s` }}>
          <Caja x={0} y={0} z={i * SEP} w={ANCHO} d={FONDO} h={LOSA} c={c} clase="losa" />
          <Plano l={[[0, 0, b], [ANCHO, 0, b], [ANCHO, 0, b + MURO], [0, 0, b + MURO]]} clase="muro" c={c} /><Plano l={[[0, 0, b], [0, FONDO, b], [0, FONDO, b + MURO], [0, 0, b + MURO]]} clase="muro lado" c={c} />
          {[2, 4, 6, 8, 10].map((x) => <Linea key={x} l={[[x, 0, b], [x, 0, b + MURO]]} clase="perfil" c={c} />)}{[2, 4].map((x) => <Linea key={`y${x}`} l={[[0, x, b], [0, x, b + MURO]]} clase="perfil" c={c} />)}
          <Interior k={k} d={datos} I={I} b={b} /></g></g>; })}
        {lados.map(({ k, izq, a, x, y: t }) => <g key={k} className="guia" style={v({ "--c": `var(--area-${k})` })}><path d={`M${izq ? x + 250 : x - 14} ${(t + 17).toFixed(1)}H${(a[0] + (izq ? -26 : 26)).toFixed(1)}L${a[0].toFixed(1)} ${a[1].toFixed(1)}`} /><circle cx={a[0].toFixed(1)} cy={a[1].toFixed(1)} r="4" /></g>)}
      </svg>
      <nav className="rotulos" aria-label="Departamentos">{[...lados].reverse().map(({ k, x, y: t }) => { const f = frase(k, datos); return <Link key={k} href={`/${k}`} className="rotulo-piso" data-activo={(entrando ?? sobre) === k} data-tenue={activo >= 0 && (entrando ?? sobre) !== k} onPointerEnter={(e) => apuntar(e, k)} onPointerLeave={() => setSobre(null)} onFocus={() => setSobre(k)} onBlur={() => setSobre(null)} onClick={(e) => entrar(e, k)}
        style={v({ "--c": `var(--area-${k})`, "--x": `${((x / W) * 100).toFixed(2)}%`, "--y": `${((t / alto) * 100).toFixed(2)}%` })}><h2>{NOMBRE[k]}</h2><p>{f.dato}</p>{f.falta && <em>{f.falta}</em>}</Link>; })}</nav>
    </div>
    {children}
  </div>;
}
