"use client";
import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { contarPendientes, olvidarTodo } from "@/ui/borrador";

interface Instalada { version: string; revision: string; usuario: string }
const CtxInstalada = createContext<Instalada>({ version: "", revision: "", usuario: "" });
export const useInstalada = () => useContext(CtxInstalada);
const VISTA = "soren:novedades";
const leida = () => { try { return localStorage.getItem(VISTA); } catch { return null; } };

/** Pregunta cada 5 minutos, y al volver a la pestaña, si SOREN cambió de versión. Avisa y nunca recarga por su cuenta. */
export function VigilarVersion({ children, ...actual }: Instalada & { children: ReactNode }) {
  const [nueva, setNueva] = useState<string | null>(null), [oculta, setOculta] = useState(false), [guardados, setGuardados] = useState(0);
  const { version, revision, usuario } = actual;
  useEffect(() => setGuardados(contarPendientes(usuario, revision)), [usuario, revision]);
  useEffect(() => {
    let ultima = Date.now();
    const mirar = async () => {
      ultima = Date.now();
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        if (!r.ok) return;
        const x = await r.json() as { version: string; revision: string };
        setNueva(x.revision !== revision ? x.version : null);
      } catch { /* sin conexión o actualizándose: se vuelve a preguntar */ }
    };
    const volver = () => { if (document.visibilityState === "visible" && Date.now() - ultima > 60_000) void mirar(); };
    const reloj = setInterval(() => void mirar(), 300_000);
    addEventListener("soren:version", mirar); document.addEventListener("visibilitychange", volver);
    return () => { clearInterval(reloj); removeEventListener("soren:version", mirar); document.removeEventListener("visibilitychange", volver); };
  }, [revision]);
  return <CtxInstalada value={{ version, revision, usuario }}>
    <div role="status" aria-live="polite">
      {nueva && !oculta && <div className="franja"><span>{nueva === version ? "SOREN se actualizó." : `SOREN se actualizó a la versión ${nueva}.`} Termina lo que estás haciendo y recarga cuando te acomode: los formularios sin guardar se conservan.</span><button type="button" className="boton chico" onClick={() => location.reload()}>Recargar ahora</button><button type="button" className="boton texto" onClick={() => setOculta(true)}>Más tarde</button></div>}
      {!nueva && guardados > 0 && <div className="franja"><span>{guardados === 1 ? "Conservamos un formulario que" : `Conservamos ${guardados} formularios que`} no alcanzaste a guardar antes de la actualización. Vuelve a abrirlo y aparecerá lo que escribiste.</span><button type="button" className="boton texto" onClick={() => setGuardados(0)}>Entendido</button></div>}
    </div>
    {children}
  </CtxInstalada>;
}
export function EnlaceVersion({ version }: { version: string }) {
  const [sinLeer, setSinLeer] = useState(false);
  useEffect(() => {
    const mirar = () => setSinLeer(leida() !== version);
    mirar(); addEventListener("soren:novedades", mirar);
    return () => removeEventListener("soren:novedades", mirar);
  }, [version]);
  return <Link href="/novedades" className="version">SOREN {version}{sinLeer && <b>Novedades</b>}</Link>;
}
export function NovedadesVistas({ version }: { version: string }) {
  useEffect(() => { try { localStorage.setItem(VISTA, version); } catch { /* almacenamiento bloqueado */ } dispatchEvent(new Event("soren:novedades")); }, [version]);
  return null;
}
export function CerrarSesion({ accion }: { accion: () => Promise<void> }) {
  return <form action={accion} onSubmit={olvidarTodo}><button className="boton chico">Cerrar sesión</button></form>;
}
