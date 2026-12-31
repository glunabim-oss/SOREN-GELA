"use client";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
import { CtxDialogo } from "@/ui/cliente";

interface Props { area: string; titulo: string; nota?: string; children: ReactNode }
/** Al ir a otra pantalla, Next conserva lo último que mostró este espacio: fuera de /crear no se dibuja. */
export const Hoja = (p: Props) => (usePathname().startsWith("/crear/") ? <Abierta {...p} /> : null);
/** Formulario al costado, sobre la pantalla en la que se estaba. Tiene su propia dirección: volver atrás lo cierra. */
function Abierta({ area, titulo, nota, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null), router = useRouter(), id = useId();
  useEffect(() => { const d = ref.current; d?.showModal(); d?.querySelector<HTMLElement>("form input:not([type=hidden]), form select, form textarea")?.focus(); }, []);
  const cerrar = useCallback((ir?: string) => { if (!ir) router.back(); }, [router]);
  return <dialog ref={ref} className="hoja-lado" data-area={area} aria-labelledby={id} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); cerrar(); } }} onPointerDown={(e) => { if (e.target === ref.current) cerrar(); }}>
    <div><header><h2 id={id}>{titulo}</h2><button type="button" className="cerrar" aria-label="Cerrar" onClick={() => cerrar()}>×</button></header>{nota && <p className="tenue">{nota}</p>}<CtxDialogo value={cerrar}>{children}</CtxDialogo></div></dialog>;
}
