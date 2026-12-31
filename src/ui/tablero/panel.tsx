"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/** Detalle de un registro a la derecha del tablero. No bloquea la tabla: se puede seguir trabajando con él abierto. */
export function Panel({ titulo, detalle, secciones }: { titulo: ReactNode; detalle?: ReactNode; secciones: { id: string; t: string; contenido: ReactNode }[] }) {
  const ruta = usePathname(), p = useSearchParams(), router = useRouter(), ref = useRef<HTMLElement>(null);
  const con = (cambio: Record<string, string | null>) => { const q = new URLSearchParams(p); for (const [k, v] of Object.entries(cambio)) if (v === null) q.delete(k); else q.set(k, v); return q.size ? `${ruta}?${q}` : ruta; };
  const cerrar = () => router.push(con({ elemento: null, seccion: null }), { scroll: false });
  const abierta = secciones.find((s) => s.id === p.get("seccion")) ?? secciones[0]!, elemento = p.get("elemento");
  useEffect(() => { ref.current?.focus(); }, [elemento]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open], :popover-open")) cerrar(); };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  });
  return <aside ref={ref} tabIndex={-1} className="panel-lateral" aria-label="Detalle del registro">
    <header><div><h2>{titulo}</h2>{detalle && <div className="menor tenue">{detalle}</div>}</div><button type="button" className="boton chico" onClick={cerrar}>Cerrar</button></header>
    {secciones.length > 1 && <nav aria-label="Secciones del registro">{secciones.map((s) => <button key={s.id} type="button" aria-pressed={s === abierta} onClick={() => history.replaceState(null, "", con({ seccion: s === secciones[0] ? null : s.id }))}>{s.t}</button>)}</nav>}
    {/* Las demás secciones siguen montadas: lo que se estaba escribiendo no se pierde al cambiar. */}
    {secciones.map((s) => <div key={s.id} hidden={s !== abierta}>{s.contenido}</div>)}
  </aside>;
}
